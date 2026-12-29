"""The loop that answers a question: read it, search, follow links, check, answer.

    start -> search -> check -> answer
      |       ^         |
              |         +-> follow a person, place or thing to other echoes -> check
      |       +---------+
      +-> answered already by the closest echoes: most questions end here

It works on a `Graph` that was loaded for the asker, so every tool can only reach what the
asker may open, and the model picks from numbered choices, never ids. Each round costs one
small call, and MOST_ROUNDS ends it. No database connection is open while it runs.
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from functools import cached_property
from typing import TypedDict
from zoneinfo import ZoneInfo

from koodu import clock
from koodu.ai import Ctx, ask, words
from koodu.features.ask.graph import Graph
from koodu.features.ask.search import Finder

MOST_ROUNDS = 4  # looks after the first search
# Echoes in one answer. In a courtyard with a year of echoes, the ones needed are often not among
# the closest 12, and nearly always among the closest 24 (tried 29 Dec 2026).
MOST_READ = 24
MOST_IN_DAYS = 40  # for "what happened in March"
# Long echoes fill it sooner, but this many are always read.
MOST_CHARS, AT_LEAST = 12_000, 12
PER_LOOK = 6
MOST_LINKS = 60
MOST_MORE = 20
MOST_NAMES = 12  # other names of one person
ECHO_CHARS = 1500
RULES_ENOUGH = 0.34  # the share of the question that plain rules must find


class State(TypedDict):
    question: str
    searches: list[str]
    looked: list[str]
    read: list[str]
    steps: list[dict]
    next: dict
    rounds: int
    result: dict
    first: dict  # the first look, when it was not enough


@dataclass
class Outcome:
    state: str  # found | none | unsure | failed
    answer: str
    source: str
    steps: list[dict]
    read: list[str]
    cited: list[str]


@dataclass
class Asker:
    graph: Graph
    ctx: Ctx
    before: list[dict] = field(default_factory=list)  # [{asked, answered}], oldest first
    before_echoes: list[str] = field(default_factory=list)  # what the last answer rested on
    photo: dict | None = None  # {"shows", "things"}, when they added one
    tz: str = "Asia/Kolkata"

    @cached_property
    def finder(self) -> Finder:
        return Finder(self.graph)

    # --- the nodes --------------------------------------------------------------------------

    async def plan(self, state: State) -> dict:
        asked = state["question"]
        found = await ask.read(asked, self.before, self.ctx, self.photo, self._now())
        if found is None and self.before and len(words.terms(asked)) < 4:
            # Plain rules: a short question goes on from the one before it.
            return {"question": f"{self.before[-1]['asked']} {asked}", "searches": [asked]}
        if found is None or not found.value:
            return {"searches": [asked, *(self.photo["things"][:2] if self.photo else [])]}
        full = found.value["question"]
        out = {"question": full, "searches": found.value["searches"] or [full]}
        return out | {"days": found.value.get("days")}

    async def start(self, state: State) -> dict:
        """The closest echoes, read all at once, answer most questions by themselves and in half
        the time. The loop over the map is for the rest, and is planned meanwhile."""
        if ask.engine() == "fake":
            return await self.plan(state)
        if self.before or self.photo:  # the question may lean on them: complete it first
            planned = await self.plan(state)
            quick = await self._quick(planned.get("question", state["question"]))
        else:
            planned, quick = await asyncio.gather(self.plan(state), self._quick(state["question"]))
        if days := planned.pop("days", None):
            quick = await self._told_in(planned["question"], *days) or quick
        return planned | quick

    async def _told_in(self, question: str, start: date, end: date) -> dict:
        """What happened in March: the echoes told then, not those that sound like the question.
        Empty when there are none, or no answer in them."""
        zone, graph = ZoneInfo(self.tz), self.graph
        when = {id: clock.parse(graph.echoes[id]["created_at"]) for id in self.finder.docs}
        then = [id for id, at in when.items() if start <= at.astimezone(zone).date() <= end]
        if not then:
            return {}
        vector = (await self._vectors([question]))[0]
        ranked = self.finder.rank(question, vector, among=then, least=-1.0)
        read = self._add([], [id for _, id in ranked], MOST_IN_DAYS)
        read.sort(key=when.get)
        lines = await ask.in_days(question, self._evidence(read, []), self.ctx)
        if not lines:
            return {}
        said = " – ".join(f"{day.day}.{day.month}.{day.year}" for day in (start, end))
        result = {"state": "found", "answer": " ".join(line for _, line in lines), "missing": ""}
        result |= {"cited": [read[n - 1] for n, _ in lines], "source": self._source}
        steps = [{"do": "search", "words": said, "found": read}]
        return {"read": read, "steps": steps, "result": result}

    async def _quick(self, question: str) -> dict:
        look = self._named(question)
        vector = (await self._vectors([look]))[0]
        ranked = self.finder.rank(look, vector, least=0.12)
        read = [id for id in self.before_echoes if id in self.graph.echoes]
        new = self._add(read, [id for _, id in ranked[:MOST_READ]])
        if not read:
            return {}
        steps = [{"do": "search", "words": question, "found": new}]
        result = (await self.answer({"question": question, "read": read}))["result"]
        out = {"first": {"read": read, "steps": steps, "result": result}}
        if result["state"] == "found" and not result["missing"]:
            return out | {"read": read, "steps": steps, "result": result}
        # The part it did find is where the next look starts.
        return out | {"read": list(result.get("cited", []))}

    async def close(self, state: State) -> dict:
        """What to say when the loop is done. If it found nothing, a part that the first look
        did find is better than nothing, and "not sure" is truer than "never told"."""
        out, first = await self.answer(state), state.get("first")
        if first and out["result"]["state"] != "found":
            if first["result"]["state"] in ("found", "unsure"):
                out = {"result": first["result"], "read": first["read"], "steps": first["steps"]}
        if out["result"]["state"] in ("none", "unsure"):
            return out | await self._related(state, out)
        return out

    async def _related(self, state: State, out: dict) -> dict:
        """No answer: the echoes read on the way that are about the same thing, each with a line
        on what it tells. They are offered as related, never as the answer."""
        read, steps = list(out.get("read", state["read"])), out.get("steps", state["steps"])
        first = state.get("first") or {}
        self._add(read, [*state["read"], *first.get("read", [])])
        if not read:
            return {}
        near = await ask.related(state["question"], self._evidence(read, []), self.ctx, self.photo)
        if not near:
            return {}
        ids = [read[n - 1] for n, _ in near]
        step = {"do": "related", "found": ids, "lines": [line for _, line in near]}
        return {
            "read": read,
            "steps": [*steps, step],
            "result": out["result"] | {"cited": ids},
        }

    async def search(self, state: State) -> dict:
        read, steps, looked = list(state["read"]), list(state["steps"]), list(state["looked"])
        if not steps and self.before_echoes:
            self._add(read, [id for id in self.before_echoes if id in self.graph.echoes])
        looks = state["searches"]
        vectors = await self._vectors(looks)
        for look, vector in zip(looks, vectors, strict=True):
            ranked = self.finder.rank(look, vector, least=0.12)
            new = self._add(read, [id for _, id in ranked[:PER_LOOK]])
            looked.append(look)
            steps.append({"do": "search", "words": look, "found": new})
        self._replies(read, steps)
        return {"read": read, "steps": steps, "looked": looked, "searches": []}

    async def follow(self, state: State) -> dict:
        read, steps, looked = list(state["read"]), list(state["steps"]), list(state["looked"])
        id = state["next"]["entity"]
        vector = (await self._vectors([state["question"]]))[0]
        others = (self.graph.entities[id].echoes | self.graph.perhaps(id)) - set(read)
        ranked = self.finder.rank(state["question"], vector, among=others, least=-1.0)
        new = self._add(read, [e for _, e in ranked[:PER_LOOK]])
        looked.append(self.graph.called(id))
        steps.append({"do": "follow", "entity": id, "found": new})
        self._replies(read, steps)
        return {"read": read, "steps": steps, "looked": looked}

    async def check(self, state: State) -> dict:
        rounds = state["rounds"] + 1
        looks = [step for step in state["steps"] if step["do"] != "replies"]
        in_vain = rounds > 2 and not looks[-1]["found"]
        if rounds > MOST_ROUNDS or in_vain or len(state["read"]) >= MOST_READ:
            return {"rounds": rounds, "next": {"do": "answer"}}
        more = self._more(state["question"], state["read"])
        found = await ask.check(
            state["question"], self._evidence(state["read"], more), state["looked"], self.ctx
        )
        if found is None:
            step = self._rule(state["question"], state["read"], more)
        elif not found.value:
            step = {"do": "answer"}
        else:
            step = found.value
            if step["do"] == "follow":
                n = step["who"]
                step = {"do": "follow", "entity": more[n - 1]} if 1 <= n <= len(more) else {}
            elif step["do"] == "search":
                new = step["words"] and step["words"] not in state["looked"]
                step = step if new else {}
        if step.get("do") not in ("search", "follow"):
            step = {"do": "answer"}
        out = {"rounds": rounds, "next": step}
        return out | {"searches": [step["words"]]} if step["do"] == "search" else out

    async def answer(self, state: State) -> dict:
        read = state["read"]
        if not read:
            return {"result": {"state": "none", "source": self._source}}
        found = await ask.answer(state["question"], self._evidence(read, []), self.ctx, self.photo)
        if found is None:
            return {"result": self._quote(state["question"], read)}
        if found.value is None:
            return {"result": {"state": "failed", "source": "fallback"}}
        cited = [read[n - 1] for n in found.value["from"]]
        how = "found" if found.value["answer"] else "unsure" if cited else "none"
        return {
            "result": {
                "state": how,
                "answer": found.value["answer"],
                "cited": cited,
                "source": found.source,
                "missing": found.value.get("missing", ""),
            }
        }

    # --- what the model is shown --------------------------------------------------------------

    def _evidence(self, read: list[str], more: list[str]) -> dict:
        graph, place = self.graph, {id: n for n, id in enumerate(read, 1)}
        echoes = []
        for id, n in place.items():
            row = graph.echoes[id]
            told = clock.parse(row["created_at"])
            one = {
                "n": n,
                "by": graph.author(id),
                "told_on": self._day(told),
                "yesterday_was": self._day(told - timedelta(days=1)),
                "week_before": self._week(told),
                "told": graph.text(id)[:ECHO_CHARS],
            }
            if row["question"]:
                one["was_asked"] = row["question"]
            if id in graph.calls:
                one["said_in"] = f"a family phone call about {row['title'] or 'many things'}"
            if row["reply_to"] in place:
                one["answers"] = place[row["reply_to"]]
            echoes.append(one)
        links = [
            {
                "echo": place[f.memory_id],
                "link": " ".join(
                    filter(
                        None,
                        (
                            graph.called(f.a),
                            f.relation.replace("_", " "),
                            graph.called(f.b) if f.b else "",
                        ),
                    )
                ),
            }
            for f in graph.facts
            if f.memory_id in place
        ]
        return {
            **self._now(),
            "echoes": echoes,
            "links": links[:MOST_LINKS],
            "people": self._people(place),
            "more": [
                {"who": n, "name": graph.called(id), "kind": graph.entities[id].kind}
                for n, id in enumerate(more, 1)
            ],
        }

    def _now(self) -> dict:
        """Whose "I" and "my" it is, who their father is, and what day "last week" counts from."""
        graph = self.graph
        today = self._day(clock.now(self.ctx.world_id))
        family = [
            {"name": one.member}
            | ({"called": mine["called"]} if mine["called"] else {})
            | ({"is_their": mine["kin"].replace("_", " ")} if mine["kin"] else {})
            for one in graph.entities.values()
            if (mine := graph.mine.get(one.user_id or "")) and (mine["called"] or mine["kin"])
        ]
        out = {"asked_by": graph.people.get(graph.user_id, ""), "today": today}
        return out | ({"family": family} if family else {})

    def _named(self, question: str) -> str:
        """The question, with the name of whoever the asker calls Appa: the echoes may only say
        Suresh."""
        asked, names = set(words.split(question)), []
        for one in self.graph.entities.values():
            if any(set(words.split(w)) <= asked for w in self.graph.my_words(one.user_id)):
                names.append(one.member)
        return " ".join((question, *names))

    def _day(self, moment: datetime) -> str:
        """Sunday 14 June 2026: an echo that says "yesterday" means nothing without it."""
        there = moment.astimezone(ZoneInfo(self.tz))
        return f"{there:%A} {there.day} {there:%B %Y}"

    def _week(self, moment: datetime) -> str:
        """Mon 8 Jun, Tue 9 Jun ...: a model cannot be trusted to count back to a Sunday. Yesterday
        is said apart: read off the end of this list, it came out a day wrong now and then."""
        there = moment.astimezone(ZoneInfo(self.tz)).date()
        days = [there - timedelta(days=n) for n in range(7, 1, -1)]
        return ", ".join(f"{day:%a} {day.day} {day:%b}" for day in days)

    def _people(self, place: dict[str, int]) -> list[dict]:
        """Who is who in these echoes: without it, the check on an answer cannot know that the
        சுரேஷ் of an echo is the "Appa" of a question."""
        graph, out = self.graph, []
        tellers = {graph.echoes[id]["author_id"] for id in place}
        for id, one in graph.entities.items():
            if one.kind != "person" or not (one.echoes & set(place) or one.user_id in tellers):
                continue
            name = graph.called(id)
            # What the asker calls them is said apart: in Appa's own echo "Appa" is Thatha, and
            # the check refused true answers when it was among these names.
            also = dict.fromkeys((*one.names, one.member, *words.also_called(name)))
            also = [x for x in also if x and x != name][:MOST_NAMES]
            ins = [n for e, n in place.items() if e in one.echoes or graph.author(e) == name]
            mine = graph.my_words(one.user_id)[:MOST_NAMES]
            asker = {"asker_says": mine} if mine else {}
            out.append({"name": name, "also": also, "in": ins} | asker)
        return out

    def _more(self, question: str, read: list[str]) -> list[str]:
        """People, places and things that lead from here to echoes not read yet. Those the
        question names come first, then those in the echoes read."""
        wanted, have = words.terms(question), set(read)
        named, near = [], []
        for id, entity in self.graph.entities.items():
            if not entity.echoes - have:
                continue
            mine = self.graph.my_words(entity.user_id)
            name = words.split(" ".join((*entity.names, entity.given, entity.member, *mine)))
            if any(words.same(t, w) for t in wanted for w in name):
                named.append(id)
            elif entity.echoes & have:
                near.append(id)
        return (named + near)[:MOST_MORE]

    # --- helpers ------------------------------------------------------------------------------

    @property
    def _source(self) -> str:
        return "fake" if ask.engine() == "fake" else "sarvam"

    async def _vectors(self, texts: list[str]) -> list:
        found = await ask.embed(texts, True, self.ctx)
        if not found.value:
            return [None] * len(texts)
        model = ask.EMBED_MODEL if found.source == "sarvam" else "fake"
        return [(model, v) for v in found.value]

    def _add(self, read: list[str], ids: list[str], most: int = MOST_READ) -> list[str]:
        new, size = [], sum(map(self._size, read))
        for id in dict.fromkeys(ids):
            if id in read:
                continue
            size += self._size(id)
            if len(read) >= most or (size > MOST_CHARS and len(read) >= AT_LEAST):
                break
            read.append(id)
            new.append(id)
        return new

    def _size(self, id: str) -> int:
        return min(len(self.graph.text(id)), ECHO_CHARS)

    def _replies(self, read: list[str], steps: list[dict]) -> None:
        """What was said back to a story, and the story a reply was said to."""
        linked = [
            id
            for id, row in self.graph.echoes.items()
            if id in self.finder.docs
            and (row["reply_to"] in read or any(self._above(r) == id for r in read))
        ]
        new = self._add(read, linked)
        if new:
            steps.append({"do": "replies", "found": new})

    def _above(self, id: str) -> str | None:
        return self.graph.echoes[id]["reply_to"]

    # --- plain rules, when there is no key ------------------------------------------------------

    def _rule(self, question: str, read: list[str], more: list[str]) -> dict:
        """Follow the link whose echoes say most about the part not found yet."""
        wanted = words.terms(question)
        have = set().union(*(self.finder.covers(wanted, id) for id in read))
        best, gain = None, 0.0
        for id in more:
            for echo in self.graph.entities[id].echoes - set(read):
                new = self.finder.share(wanted, self.finder.covers(wanted, echo) - have)
                if new > gain:
                    best, gain = id, new
        return {"do": "follow", "entity": best} if best else {"do": "answer"}

    def _quote(self, question: str, read: list[str]) -> dict:
        """The sentence that fits the question best, in the teller's own words."""
        wanted = words.terms(question)
        left, cited = set(wanted), []
        while True:
            best = max(read, key=lambda id: self.finder.share(wanted, self._new(id, left)))
            new = self._new(best, left)
            if not new or best in cited:
                break
            cited.append(best)
            left -= new
        if self.finder.share(wanted, set(wanted) - left) < RULES_ENOUGH:
            return {"state": "none", "source": "fake"}
        told = {one["answered"] for one in self.before}
        lines = [
            (self.finder.share(wanted, {t for t in wanted if self._in(t, s)}), -n, s, id)
            for n, id in enumerate(cited)
            for s in words.sentences(self.graph.text(id))
            if s not in told
        ]
        if not lines:
            return {"state": "none", "source": "fake"}
        return {"state": "found", "answer": max(lines)[2], "cited": cited, "source": "fake"}

    def _new(self, id: str, left: set) -> set:
        return self.finder.covers([t for t in left], id)

    @staticmethod
    def _in(term: str, sentence: str) -> bool:
        return any(words.same(term, w) for w in words.split(sentence))


def _flow(asker: Asker):
    # Imported on first use: it takes a moment, and most of the app never asks.
    from langgraph.graph import END, START, StateGraph

    flow = StateGraph(State)
    steps = {"plan": asker.start, "answer": asker.close}
    for name in ("plan", "search", "follow", "check", "answer"):
        flow.add_node(name, steps.get(name) or getattr(asker, name))
    flow.add_edge(START, "plan")
    flow.add_conditional_edges(
        "plan", lambda state: END if state["result"] else "search", [END, "search"]
    )
    flow.add_edge("search", "check")
    flow.add_edge("follow", "check")
    flow.add_conditional_edges(
        "check", lambda state: state["next"]["do"], ["search", "follow", "answer"]
    )
    flow.add_edge("answer", END)
    return flow.compile()


answering = 0  # questions being answered now; reading new echoes waits for them


async def run(asker: Asker, question: str, links: bool = True, look: int = PER_LOOK) -> Outcome:
    """With `links` off it is plain search for the `look` closest echoes and nothing more, for
    comparing the two."""
    global answering
    answering += 1
    try:
        return await _run(asker, question, links, look)
    finally:
        answering -= 1


async def _run(asker: Asker, question: str, links: bool, look: int) -> Outcome:
    from langsmith import tracing_context

    state: State = {
        "question": question,
        "searches": [question],
        "looked": [],
        "read": [],
        "steps": [],
        "next": {},
        "rounds": 0,
        "result": {},
        "first": {},
    }
    if links:
        # LangGraph can send traces to an outside service when a machine is set up for it.
        # These are people's own stories, so never here.
        with tracing_context(enabled=False):
            state = await _flow(asker).ainvoke(state, {"recursion_limit": 40})
    else:
        vector = (await asker._vectors([question]))[0]
        ranked = asker.finder.rank(question, vector)
        state["read"] = [id for _, id in ranked[:look]]
        state["steps"] = [{"do": "search", "words": question, "found": state["read"]}]
        state |= await asker.answer(state)
    result = state["result"]
    return Outcome(
        result["state"],
        result.get("answer", ""),
        result["source"],
        state["steps"],
        state["read"],
        result.get("cited", []),
    )
