"""The family map, as one person may see it.

`Graph` is loaded for one viewer and one courtyard, and holds only what comes from echoes
that person may open now (memories/store.py decides). Everything else is built on it: the
map, the search and the agent. So nothing a person may not see can reach a screen, a prompt
or an answer, whatever a model asks for.

A person or place has no words of its own here. Its name comes from the echoes the viewer
may see, so two people can see the same person under different names, and a name that only a
private echo uses stays private.
"""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field
from difflib import SequenceMatcher
from itertools import combinations

from koodu import people, policy
from koodu.ai import ask, words
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.memories import store
from koodu.ids import new_id

ALIKE = 0.82  # how close two names must be before the family is asked
MOST_QUESTIONS = 5
BOTH_WAYS = frozenset({"met", "married", "sibling_of", "friend_of", "was_with"})


# (someone to the viewer, a word of theirs, who that is to the viewer)
_ONCE_REMOVED = (
    ("father", "father", "fathers_father"),
    ("father", "mother", "fathers_mother"),
    ("mother", "father", "mothers_father"),
    ("mother", "mother", "mothers_mother"),
    ("father", "wife", "mother"),
    ("mother", "husband", "father"),
    ("fathers_father", "wife", "fathers_mother"),
    ("fathers_mother", "husband", "fathers_father"),
    ("mothers_father", "wife", "mothers_mother"),
    ("mothers_mother", "husband", "mothers_father"),
)


def _family_word(kin: str | None) -> str:
    return words.chosen(people.GENERAL.get(kin or "", kin or ""))


@dataclass
class Entity:
    id: str
    kind: str
    user_id: str | None = None
    given: str = ""  # the name the family chose
    member: str = ""  # the name in the app, for someone in the courtyard
    names: Counter = field(default_factory=Counter)
    kin: Counter = field(default_factory=Counter)  # (relation, whose id) as the echoes say
    latin: set = field(default_factory=set)
    echoes: set = field(default_factory=set)
    parts: list = field(default_factory=list)  # what was joined into it


@dataclass(frozen=True)
class Fact:
    id: str
    memory_id: str
    a: str
    relation: str
    b: str | None
    quote: str


class Graph:
    def __init__(self, conn: Conn, user_id: str, group_id: str):
        group = policy.require_group(conn, user_id, group_id)
        self.mine = people.in_group(conn, user_id, group)  # who everyone is to the viewer
        self.group_id, self.user_id = group_id, user_id
        rows = store.visible(conn, user_id, group_id, False)
        rows += store.visible(conn, user_id, group_id, False, replies=True)
        self.open = {row["id"]: row for row in rows}
        agreed = {r["user_id"] for r in conn.execute("SELECT * FROM ask_agree WHERE yes = 1")}
        # Everything here is made from these: open to the viewer, and told by someone who said
        # that Koodu may read their echoes.
        self.echoes = {id: row for id, row in self.open.items() if row["author_id"] in agreed}
        # Kept from a recorded group call (features/calls/tape.py).
        self.calls = {row["memory_id"] for row in conn.execute("SELECT memory_id FROM call_echo")}
        self.people = {
            row["id"]: row["name"] or row["handle"]
            for row in conn.execute(
                "SELECT id, name, handle FROM app_user WHERE id IN (SELECT user_id FROM member"
                " WHERE group_id = ?1) OR id IN (SELECT author_id FROM memory WHERE group_id = ?1)",
                (group_id,),
            )
        }
        hidden = policy.hidden(conn, user_id)
        raw = {
            row["id"]: row
            for row in conn.execute("SELECT * FROM ask_entity WHERE group_id = ?", (group_id,))
        }
        apart = {
            frozenset((row["a"], row["b"]))
            for row in conn.execute(
                "SELECT x.* FROM ask_apart x JOIN ask_entity e ON e.id = x.a WHERE e.group_id = ?",
                (group_id,),
            )
        }
        self.root = {id: self._top(raw, id) for id in raw}
        self.known = self._known(conn, raw, apart)
        self.root |= {id: self.known.get(top, top) for id, top in self.root.items()}
        gone = {id for id, row in raw.items() if row["user_id"] in hidden}
        gone |= {id for id, top in self.root.items() if top in gone}

        self.entities: dict[str, Entity] = {}
        for row in conn.execute(
            "SELECT m.* FROM ask_mention m JOIN ask_entity e ON e.id = m.entity_id"
            " WHERE e.group_id = ? ORDER BY m.rowid",
            (group_id,),
        ):
            id = row["entity_id"]
            if row["memory_id"] not in self.echoes or id in gone:
                continue
            self._mention(raw, id, row)
        # Everyone in the courtyard can be matched to a name, also before they have told an echo.
        here = policy.active_members(conn, group_id)
        for id, row in raw.items():
            if row["user_id"] in here and id not in gone and id not in self.entities:
                name = self.people.get(row["user_id"], "")
                self.entities[id] = Entity(id, "person", row["user_id"], member=name)
        self.facts: list[Fact] = []
        both: set = set()
        for row in conn.execute(
            "SELECT f.* FROM ask_fact f JOIN memory m ON m.id = f.memory_id"
            " WHERE m.group_id = ? AND f.removed = 0 ORDER BY f.rowid",
            (group_id,),
        ):
            a, b = self.root.get(row["subject"]), self.root.get(row["object"])
            if row["memory_id"] not in self.echoes or a not in self.entities:
                continue
            if row["object"] and (b not in self.entities or a == b):
                continue
            if row["relation"] in BOTH_WAYS:  # said from either side, it is one fact
                pair = (row["memory_id"], row["relation"], frozenset((a, b)))
                if pair in both:
                    continue
                both.add(pair)
            self.facts.append(
                Fact(row["id"], row["memory_id"], a, row["relation"], b, row["quote"])
            )
        self.vectors = {
            row["memory_id"]: (row["model"], row["vector"])
            for row in conn.execute(
                "SELECT v.* FROM ask_vector v JOIN memory m ON m.id = v.memory_id"
                " WHERE m.group_id = ?",
                (group_id,),
            )
            if row["memory_id"] in self.echoes
        }
        self.apart = {frozenset(self.root.get(id) for id in pair) for pair in apart}

    def _known(self, conn: Conn, raw: dict, apart: set) -> dict[str, str]:
        """The viewer said that Suresh is their father, so the "my father" of their own echoes is
        Suresh, and the "Paati" of them is the one they call Paati. Only in what this viewer
        sees: the relation is theirs, and nothing is joined."""
        members = {row["user_id"]: id for id, row in raw.items() if row["user_id"]}
        out = {}
        for kin in words.ONLY_ONE:
            who = [p for p, one in self.mine.items() if one["kin"] == kin and p in members]
            said = next(
                (id for id, r in raw.items() if r["key"] == f"kin:{kin}:{self.user_id}"), None
            )
            if len(who) != 1 or said is None or raw[said]["merged_into"]:
                continue
            into = members[who[0]]
            if frozenset((said, into)) not in apart:
                out[said] = into
        # And once removed: my father's father, when his son only says "Appa".
        for near, kin, theirs in _ONCE_REMOVED:
            who = [p for p, one in self.mine.items() if one["kin"] == near and p in members]
            them = [p for p, one in self.mine.items() if one["kin"] == theirs and p in members]
            if len(who) != 1 or len(them) != 1:
                continue
            said = next((id for id, r in raw.items() if r["key"] == f"kin:{kin}:{who[0]}"), None)
            into = members[them[0]]
            if said and not raw[said]["merged_into"] and frozenset((said, into)) not in apart:
                out[said] = into
        mine = [(words.plain(one["called"] or ""), p) for p, one in self.mine.items()]
        for row in conn.execute(
            "SELECT DISTINCT e.id, e.key, m.name FROM ask_entity e JOIN ask_mention m"
            " ON m.entity_id = e.id WHERE e.group_id = ? AND e.key LIKE 'kin:%'"
            " AND e.merged_into IS NULL",
            (self.group_id,),
        ):
            parts = row["key"].split(":")
            if len(parts) < 5 or parts[2] != self.user_id:
                continue
            said = {parts[4], words.plain(row["name"])}
            who = {p for word, p in mine if word in said and p in members}
            if len(who) == 1 and frozenset((row["id"], members[min(who)])) not in apart:
                out[row["id"]] = members[min(who)]
        return out

    @staticmethod
    def _top(raw: dict, id: str) -> str:
        seen = {id}
        while (up := raw[id]["merged_into"]) and up in raw and up not in seen:
            id = up
            seen.add(up)
        return id

    def _mention(self, raw: dict, id: str, row) -> None:
        top = self.root[id]
        entity = self.entities.get(top)
        if entity is None:
            entity = self.entities[top] = Entity(top, raw[top]["kind"])
        own = raw[id]
        # Also when only another name of theirs, joined into them, is in an echo.
        if member := own["user_id"] or raw[top]["user_id"]:
            entity.user_id = member
            entity.member = self.people.get(member, "")
        if id == top:
            entity.given = own["name"]
        elif id not in self.known and not any(part["id"] == id for part in entity.parts):
            entity.parts.append({"id": id})
        if own["key"].startswith("name:"):
            entity.latin.add(own["key"].split(":", 2)[2])
        entity.echoes.add(row["memory_id"])
        if row["kin"]:
            author = self.echoes[row["memory_id"]]["author_id"]
            entity.kin[(row["kin"], author)] += 1
        if row["name"]:
            entity.names[row["name"]] += 1

    # --- names ------------------------------------------------------------------------------

    def label(self, id: str) -> dict:
        """{"name"} or, for "my father" in someone's echo, {"name", "kin", "of"}."""
        entity = self.entities[id]
        if entity.given or entity.member:
            return {"name": entity.given or entity.member}
        name = entity.names.most_common(1)[0][0]
        if entity.kin and not words.own_name(name):
            (kin, of), _ = entity.kin.most_common(1)[0]
            return {"name": name, "kin": kin, "of": self.people.get(of, "")}
        return {"name": name}

    def my_words(self, user_id: str | None) -> list[str]:
        """What the viewer may call someone in a question: their own word, and Appa, father and
        அப்பா for the one they chose as their father. Nothing for a relation that two people have."""
        one = self.mine.get(user_id or "")
        if not one:
            return []
        kin = _family_word(one["kin"])
        alone = sum(_family_word(x["kin"]) == kin for x in self.mine.values()) == 1
        return [
            *filter(words.split, [one["called"] or ""]),
            *(words.KIN[kin] if kin and alone else ()),
        ]

    def called(self, id: str) -> str:
        """One line for a prompt."""
        label = self.label(id)
        return f"{label['of']}'s {label['kin']}" if "kin" in label else label["name"]

    def text(self, memory_id: str) -> str:
        row = self.open[memory_id]
        return row["transcript"] or row["text"]

    def author(self, memory_id: str) -> str:
        return self.people.get(self.open[memory_id]["author_id"], "")

    # --- for the screens ----------------------------------------------------------------------

    def brief(self, id: str) -> dict:
        entity = self.entities[id]
        return self.label(id) | {
            "id": id,
            "kind": entity.kind,
            "user_id": entity.user_id,
            "echoes": len(entity.echoes),
            "mine": self.mine.get(entity.user_id or "", people.NOBODY),
        }

    def echo(self, memory_id: str) -> dict:
        row = self.open[memory_id]
        return {
            "id": row["id"],
            "open": row["reply_to"] or row["id"],  # a reply is read under its story
            "reply": row["reply_to"] is not None,
            "title": row["title"] or row["question"],
            "words": self.text(memory_id),
            "lang": row["lang"],
            "audio": row["file"] is not None,
            "call": memory_id in self.calls,
            "at": row["created_at"],
            "author": {"id": row["author_id"], "name": self.author(memory_id)},
        }

    def line(self, fact: Fact) -> dict:
        return {
            "id": fact.id,
            "a": self.brief(fact.a),
            "relation": fact.relation,
            "b": self.brief(fact.b) if fact.b else None,
            "quote": fact.quote,
            "echo": self.echo(fact.memory_id),
        }

    def about(self, id: str) -> list[Fact]:
        return [f for f in self.facts if id in (f.a, f.b)]

    def need(self, id: str) -> Entity:
        """The entity this person may see, by its own id or one joined into it. Else 404."""
        entity = self.entities.get(self.root.get(id, ""))
        if entity is None:
            raise ApiError(404)
        return entity

    # --- is this the same person? ---------------------------------------------------------------

    def _alike(self, a: Entity, b: Entity) -> int:
        """How good a question "are these two the same?" is. 0: not worth asking."""
        if a.kind != b.kind or (a.user_id and b.user_id):
            return 0
        mine, yours = self._names(a), self._names(b)
        if any(self._near(x, y, a.kind) for x in mine for y in yours):
            return 3
        for one, other in ((a, b), (b, a)):
            # "Arjun's father", and someone in the courtyard called Appa.
            if one.kin and other.user_id and not self._names(one):
                for kin, of in one.kin:
                    if of == self.user_id and (self.mine.get(other.user_id) or {}).get("kin"):
                        continue  # they have said who that is
                    if of != other.user_id and words.could_be(
                        kin, self.people.get(of, ""), other.member
                    ):
                        return 2
        # The same family word from one person, twice: one uncle, or two?
        return int(bool(set(a.kin) & set(b.kin)) and not (mine and yours))

    @staticmethod
    def _names(one: Entity) -> set[str]:
        """Its names without family words, in English letters and as written."""
        said = {words.own_name(n) for n in (*one.latin, *one.names, one.member, one.given)}
        return said - {""}

    @staticmethod
    def _near(x: str, y: str, kind: str) -> bool:
        if min(len(x), len(y)) < 4:
            return False
        if SequenceMatcher(None, x, y).ratio() >= ALIKE:
            return True
        # Raman, and Raman Iyer. Not Trichy, and Trichy station.
        return (
            kind == "person"
            and x.split()[0] == y.split()[0]
            and 1
            in (
                len(x.split()),
                len(y.split()),
            )
        )

    def perhaps(self, id: str) -> set[str]:
        """The echoes of others who go by this name, Iqbal Bhai and Iqbal Uncle, unless the family
        said that they are two. They are worth reading, and stay two: nothing is joined."""
        me = self.entities[id]
        like = (e for e in self.entities.values() if frozenset((id, e.id)) not in self.apart)
        return set().union(*(e.echoes for e in like if e.id != id and self._alike(me, e) == 3))

    def maybe_same(self) -> list[tuple[str, str]]:
        """Pairs worth asking the family about. Nothing is ever joined without a yes."""
        named = sorted(self.entities.values(), key=lambda e: (-len(e.echoes), e.id))
        found = [
            (how, a.id, b.id)
            for a, b in combinations([e for e in named if e.kind in ("person", "place")], 2)
            if frozenset((a.id, b.id)) not in self.apart and (how := self._alike(a, b))
        ]
        found.sort(key=lambda pair: -pair[0])
        return [(a, b) for _, a, b in found[:MOST_QUESTIONS]]


# --- writing it down ---------------------------------------------------------------------------


def _entity(conn: Conn, group_id: str, kind: str, key: str, user_id: str | None = None) -> str:
    conn.execute(
        "INSERT OR IGNORE INTO ask_entity(id, group_id, kind, key, user_id) VALUES (?, ?, ?, ?, ?)",
        (new_id(), group_id, kind, key, user_id),
    )
    return conn.execute(
        "SELECT id FROM ask_entity WHERE group_id = ? AND key = ?", (group_id, key)
    ).fetchone()["id"]


def member(conn: Conn, group_id: str, user_id: str) -> str:
    return _entity(conn, group_id, "person", f"user:{user_id}", user_id)


def _resolve(conn: Conn, memory, one: dict, by_name: dict[str, str | None]) -> str:
    """Which person or place a name means. A family word belongs to its speaker: அப்பா in
    Paati's echo is not the அப்பா in Arjun's."""
    group, author = memory["group_id"], memory["author_id"]
    if one.get("whose"):  # "his wife", "Joseph's brother": known only from this echo
        return _entity(conn, group, "person", f"of:{memory['id']}:{words.plain(one['name'])}")
    # அண்ணன் ராமன் is Raman, whoever says it.
    named = words.own_name(one["latin"]) if words.own_name(one["name"]) else ""
    if one["kin"] and (one["kin"] in words.ONLY_ONE or not named):
        key = f"kin:{one['kin']}:{author}"
        if one["kin"] not in words.ONLY_ONE:
            key += f":{memory['id']}:{words.plain(one['latin'])}"
        return _entity(conn, group, "person", key)
    plain = named if one["kin"] else words.plain(one["latin"])
    if one["kind"] == "person" and by_name.get(plain):
        return member(conn, group, by_name[plain])
    return _entity(conn, group, one["kind"], f"name:{one['kind']}:{plain}")


# A family word is a link in itself.
_BY_KIN = {
    **dict.fromkeys(("father", "mother"), "child_of"),
    **dict.fromkeys(("grandfather", "grandmother"), "grandchild_of"),
    **dict.fromkeys(("brother", "sister"), "sibling_of"),
    **dict.fromkeys(("husband", "wife"), "married"),
}


def _members_by_name(conn: Conn, group_id: str) -> dict[str, str | None]:
    """Whole names and their parts, where only one member has them."""
    found: dict[str, str | None] = {}
    marks = policy.active_members(conn, group_id)
    for id in sorted(marks):
        row = conn.execute("SELECT name, handle FROM app_user WHERE id = ?", (id,)).fetchone()
        name = row["name"] or row["handle"]
        parts = {words.plain(name)} | {w for w in words.split(name) if len(w) > 2}
        for part in parts:
            if not words.kin_of(part):
                found[part] = None if part in found else id
    return found


def save(conn: Conn, memory, found: dict) -> None:
    """Replace what is known from this echo. A fact the family took away stays away."""
    away = {
        (row["relation"], row["quote"])
        for row in conn.execute(
            "SELECT relation, quote FROM ask_fact WHERE memory_id = ? AND removed = 1",
            (memory["id"],),
        )
    }
    conn.execute("DELETE FROM ask_fact WHERE memory_id = ?", (memory["id"],))
    conn.execute("DELETE FROM ask_mention WHERE memory_id = ?", (memory["id"],))
    by_name = _members_by_name(conn, memory["group_id"])
    for id in sorted(policy.active_members(conn, memory["group_id"])):
        member(conn, memory["group_id"], id)
    speaker = member(conn, memory["group_id"], memory["author_id"])
    ids = [speaker]
    mentions = [(speaker, memory["id"], "", "")]
    facts = [dict(f) for f in found["facts"]]
    linked = {(f["a"], f["relation"], f["b"]) for f in facts}
    text = memory["transcript"] or memory["text"]
    for n, one in enumerate(found["names"], 1):
        id = _resolve(conn, memory, one, by_name)
        ids.append(id)
        mentions.append((id, memory["id"], one["name"], one["kin"]))
        relation = _BY_KIN.get(one["kin"])
        if relation and (0, relation, n) not in linked:
            said = words.plain(one["name"])
            quote = next((s for s in words.sentences(text) if said in words.plain(s)), None)
            if quote:
                facts.append({"a": 0, "relation": relation, "b": n, "quote": quote})
    numbers = dict(enumerate(ids))
    if any(ask.ABOVE in (f["a"], f["b"]) for f in facts) and memory["reply_to"]:
        teller = conn.execute(
            "SELECT author_id FROM memory WHERE id = ?", (memory["reply_to"],)
        ).fetchone()["author_id"]
        numbers[ask.ABOVE] = member(conn, memory["group_id"], teller)
        mentions.append((numbers[ask.ABOVE], memory["id"], "", ""))
    conn.executemany(
        "INSERT OR IGNORE INTO ask_mention(entity_id, memory_id, name, kin) VALUES (?, ?, ?, ?)",
        mentions,
    )
    for fact in facts:
        a, b = numbers.get(fact["a"]), numbers.get(fact["b"])
        if a is None or a == b or (b is None and fact["b"] != ask.NOBODY):
            continue
        conn.execute(
            "INSERT INTO ask_fact(id, memory_id, subject, relation, object, quote, removed)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                new_id(),
                memory["id"],
                a,
                fact["relation"],
                b,
                fact["quote"],
                int((fact["relation"], fact["quote"]) in away),
            ),
        )


# --- corrections ----------------------------------------------------------------------------------


def join(conn: Conn, graph: Graph, a: str, b: str) -> str:
    """Two names, one person. Undone with `part`. Someone in the courtyard stays themself."""
    one, other = graph.need(a), graph.need(b)
    if one.id == other.id or one.kind != other.kind or (one.user_id and other.user_id):
        raise ApiError(400)
    into, away = (
        (other, one) if other.user_id or (other.given and not one.user_id) else (one, other)
    )
    conn.execute("UPDATE ask_entity SET merged_into = ? WHERE id = ?", (into.id, away.id))
    conn.execute("DELETE FROM ask_apart WHERE (a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1)", (a, b))
    return into.id


def take_away(conn: Conn, graph: Graph, id: str, removed: bool) -> None:
    """ "That is not right", or undo it. A fact told from both sides goes as one."""
    fact = conn.execute("SELECT * FROM ask_fact WHERE id = ?", (id,)).fetchone()

    def ends(row) -> frozenset:
        return frozenset((graph.root.get(row["subject"]), graph.root.get(row["object"])))

    rows = conn.execute(
        "SELECT * FROM ask_fact WHERE memory_id = ? AND relation = ?",
        (fact["memory_id"], fact["relation"]),
    ).fetchall()
    twins = [r["id"] for r in rows if fact["relation"] in BOTH_WAYS and ends(r) == ends(fact)]
    conn.executemany(
        "UPDATE ask_fact SET removed = ? WHERE id = ?",
        [(int(removed), one) for one in {id, *twins}],
    )


def part(conn: Conn, graph: Graph, id: str) -> None:
    """Take one name out again, and remember that the two are not the same."""
    entity = graph.need(id)
    top = entity.id
    if not any(one["id"] == id for one in entity.parts):
        raise ApiError(400)
    conn.execute("UPDATE ask_entity SET merged_into = NULL WHERE id = ?", (id,))
    keep_apart(conn, top, id)


def keep_apart(conn: Conn, a: str, b: str) -> None:
    conn.execute("INSERT OR IGNORE INTO ask_apart(a, b) VALUES (?, ?)", (min(a, b), max(a, b)))
