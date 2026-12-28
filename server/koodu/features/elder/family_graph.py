"""The family's own graph: who is in the courtyard, what they shared, and how it hangs together.

Nothing is stored. `for_member` and `for_grandparent` read the ordinary tables, ask the policy
layer what this listener may know, and build a small graph in memory from what is left. Every
question is then answered by walking that graph, so a thing that may not be told cannot be
reached: it was never put in. What is deleted, or whoever leaves, is gone from the next graph.

Nodes: PERSON, GROUP, MOMENT (a photo that stays), PHOTO (a peek, until it expires), MEMORY (a
story told), STORY (this week's question), EVENT, ELDER_NOTE.

Every edge is a recorded fact. Nothing is drawn from a name, a face or a guess, and no edge says
how two people are related, because Koodu has never been told.

A grandparent hears what the whole courtyard may see and nothing else: no private or selected
memory, no reply, no reaction, no answer to this week's question, nothing marked "don't use
again", and nothing about calls or the plant.
"""

from __future__ import annotations

import unicodedata
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, datetime
from enum import StrEnum
from zoneinfo import ZoneInfo

from koodu import clock, policy
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.elder import store as elders
from koodu.features.elder.transcript import words
from koodu.features.memories import store as memories

MOST = 150  # the newest of each kind that are looked at
FAR = 3  # hops


class Kind(StrEnum):
    PERSON = "person"
    GROUP = "group"
    MOMENT = "moment"
    PHOTO = "photo"
    MEMORY = "memory"
    STORY = "story"
    EVENT = "event"
    ELDER_NOTE = "elder_note"


class Rel(StrEnum):
    MEMBER_OF = "member_of"  # person -> group
    SHARED = "shared"  # person -> moment, photo
    AUTHORED = "authored"  # person -> memory, story, elder note
    BELONGS_TO = "belongs_to"  # thing -> group
    ADDRESSED_TO = "addressed_to"  # memory, story, note, call request -> person or group
    RESPONDED_TO = "responded_to"  # person -> moment, memory -> the memory it answers
    ABOUT = "about"  # a call request -> the grandparent who made it
    RELATED_TO = "related_to"  # two memories that answer the same question


PICTURES = (Kind.MOMENT, Kind.PHOTO)
TOLD = (Kind.MEMORY, Kind.STORY)


@dataclass(frozen=True)
class Node:
    kind: Kind
    id: str
    name: str = ""  # a person's or group's name, a memory's title, an event's kind
    text: str = ""  # the words people wrote or said
    shows: str = ""  # what a computer saw in the picture: never who
    lang: str = "en"
    at: str = ""


@dataclass(frozen=True)
class Edge:
    src: str
    rel: Rel
    dst: str


@dataclass(frozen=True)
class Fact:
    """One thing that was shared, with whoever shared it and the edges that say so."""

    item: Node
    by: Node | None
    via: tuple[Edge, ...] = ()


# --- finding a name or a word -------------------------------------------------------------

_SOUNDS = {
    letter: sound
    for letters, sound in (("td", "t"), ("pbf", "p"), ("kgq", "k"), ("scjzx", "s"), ("vw", "v"))
    for letter in letters
} | {letter: letter for letter in "mnrly"}
_COMMON = set(
    "the and for was with that this from her his him she they them who what when where did does"
    " has have had are about tell anyone anybody someone share shared photo photograph picture"
    " send sent any new say said story ever just also you your our out all one".split()
)
STEM = 4  # letters: "birthday" finds "birthdays"


def _sounds(word: str) -> str:
    """The consonants of a word, alike for "Arjun" and "அர்ஜுன்"."""
    found = []
    joined = False  # to the letter before it: a doubled consonant is one sound
    for letter in word.casefold():
        name = unicodedata.name(letter, "")
        if " LETTER " not in name:
            joined = "VIRAMA" in name
            continue
        latin = name.startswith("LATIN")
        said = unicodedata.normalize("NFD", letter)[0] if latin else name.rsplit(" ", 1)[1].lower()
        if said.startswith("lll"):  # Tamil zha
            said = "l"
        sound = _SOUNDS.get(said[0])
        if sound and not (joined and found and found[-1] == sound):
            found.append(sound)
        joined = latin and bool(sound)
    return "".join(found)


def same_name(name: str, word: str) -> bool:
    """Is this spoken word one of a person's names, perhaps in another script or with an
    ending? Across scripts only with three consonants or more: "Ravi" would be a guess."""
    word = word.casefold()
    for part in words(name):
        if len(part) < 2:
            continue
        if part.isascii() == word.isascii():
            if word in (part, f"{part}'s") or (not part.isascii() and word.startswith(part)):
                return True
        elif len(_sounds(part)) >= 3 and _sounds(word).startswith(_sounds(part)):
            return True
    return False


def _alike(asked: str, there: str) -> bool:
    if asked == there:
        return True
    short, long = sorted((asked, there), key=len)
    return len(short) >= STEM and long.startswith(short)


# --- the graph ----------------------------------------------------------------------------


class FamilyGraph:
    """Read-only. Every answer is bounded, newest first, and made of nodes that are in it."""

    def __init__(self, group: Node, now: datetime, tz: str):
        self.group = group
        self.now = now
        self.tz = ZoneInfo(tz)
        self.elder = ""  # the grandparent's node, when the courtyard has one
        self.nodes: dict[str, Node] = {group.id: group}
        self._out: dict[str, list[Edge]] = defaultdict(list)
        self._in: dict[str, list[Edge]] = defaultdict(list)

    # building
    def add(self, node: Node) -> None:
        self.nodes[node.id] = node

    def link(self, src: str, rel: Rel, dst: str) -> None:
        """An edge to something this listener may not know is not drawn at all."""
        if src in self.nodes and dst in self.nodes:
            edge = Edge(src, rel, dst)
            self._out[src].append(edge)
            self._in[dst].append(edge)

    # walking
    def out(self, id: str, *rels: Rel) -> list[Edge]:
        return [e for e in self._out.get(id, []) if not rels or e.rel in rels]

    def into(self, id: str, *rels: Rel) -> list[Edge]:
        return [e for e in self._in.get(id, []) if not rels or e.rel in rels]

    def traverse(
        self, start: str, hops: int = 2, rels: Iterable[Rel] = ()
    ) -> dict[str, tuple[Edge, ...]]:
        """Everything within `hops` (at most 3), each with the shortest path that leads there."""
        rels = tuple(rels)
        found: dict[str, tuple[Edge, ...]] = {start: ()} if start in self.nodes else {}
        edge_of = list(found)
        for _ in range(min(hops, FAR)):
            onward = []
            for id in edge_of:
                for edge in self.out(id, *rels) + self.into(id, *rels):
                    other = edge.dst if edge.src == id else edge.src
                    if other not in found:
                        found[other] = (*found[id], edge)
                        onward.append(other)
            edge_of = onward
        found.pop(start, None)
        return found

    def of(self, *kinds: Kind) -> list[Node]:
        """Newest first."""
        return _newest(n for n in self.nodes.values() if n.kind in kinds)

    def people(self) -> list[Node]:
        return [n for n in self.nodes.values() if n.kind == Kind.PERSON]

    def fact(self, id: str) -> Fact | None:
        node = self.nodes.get(id)
        if node is None or node.kind in (Kind.PERSON, Kind.GROUP):
            return None
        made = self.into(id, Rel.SHARED, Rel.AUTHORED)
        by = self.nodes[made[0].src] if made else None
        return Fact(node, by, (*made[:1], *self.out(id, Rel.BELONGS_TO)[:1]))

    def day(self, node: Node) -> date | None:
        return clock.parse(node.at).astimezone(self.tz).date() if node.at else None

    def days_ago(self, node: Node) -> int | None:
        day = self.day(node)
        return None if day is None else max((self.now.astimezone(self.tz).date() - day).days, 0)

    # asking
    def get_person(self, name: str) -> Node | None:
        """Whoever goes by that name, or None when nobody does or more than one might."""
        found = [p for p in self.people() if any(same_name(p.name, word) for word in words(name))]
        return found[0] if len(found) == 1 else None

    def get_person_activity(
        self, person_id: str, limit: int = 5, day: date | None = None, kinds: Iterable[Kind] = ()
    ) -> list[Fact]:
        """What this person shared: person -> thing -> group, with its words and its time."""
        kinds = tuple(kinds)
        things = [self.nodes[e.dst] for e in self.out(person_id, Rel.SHARED, Rel.AUTHORED)]
        things = [
            n
            for n in _newest(things)
            if (not kinds or n.kind in kinds) and (day is None or self.day(n) == day)
        ]
        return self._facts(things, limit)

    def get_recent_family_context(self, limit: int = 8) -> list[Fact]:
        return self._facts(self.of(*PICTURES, *TOLD, Kind.ELDER_NOTE), limit)

    def get_photos(self, limit: int = 8) -> list[Fact]:
        return self._facts(self.of(*PICTURES), limit)

    def get_photo_context(self, id: str) -> Fact | None:
        """photo -> whoever shared it, and photo -> the courtyard."""
        node = self.nodes.get(id)
        return self.fact(id) if node and node.kind in PICTURES else None

    def get_related_stories(self, person_id: str, limit: int = 5) -> list[Fact]:
        """Stories this person told, then those that answer the same question."""
        own = self.get_person_activity(person_id, limit, kinds=TOLD)
        beside = [
            self.nodes[e.dst if e.src == fact.item.id else e.src]
            for fact in own
            for e in self.out(fact.item.id, Rel.RELATED_TO)
            + self.into(fact.item.id, Rel.RELATED_TO)
        ]
        known = {fact.item.id for fact in own}
        more = dict.fromkeys(n for n in beside if n.id not in known)
        return (own + self._facts(more, limit))[:limit]

    def get_related_memories(self, person_id: str, limit: int = 5) -> list[Fact]:
        """Memories addressed to this person by name."""
        to = [self.nodes[e.src] for e in self.into(person_id, Rel.ADDRESSED_TO)]
        return self._facts(_newest(n for n in to if n.kind in TOLD), limit)

    def terms(self, asked: str) -> list[str]:
        """The words worth looking for: no small words and nobody's name."""
        names = {w for p in self.people() for w in words(asked) if same_name(p.name, w)}
        return [w for w in words(asked) if len(w) > 2 and w not in _COMMON and w not in names]

    def search_family_context(
        self, asked: str, limit: int = 5, person_id: str = "", kinds: Iterable[Kind] = ()
    ) -> list[Fact]:
        """Things whose words, title or picture hold what was asked, best match first."""
        kinds = tuple(kinds) or (*PICTURES, *TOLD, Kind.ELDER_NOTE)
        terms = self.terms(asked)
        scored = []
        for node in self.of(*kinds):
            fact = self.fact(node.id)
            if person_id and (fact.by is None or fact.by.id != person_id):
                continue
            there = set(words(f"{node.name} {node.text} {node.shows}"))
            score = sum(any(_alike(term, w) for w in there) for term in terms)
            if score:
                scored.append((-score, fact))
        scored.sort(key=lambda pair: pair[0])  # stable: the newest of equals stays first
        return [fact for _, fact in scored[:limit]]

    def get_event_context(self, about: str, limit: int = 5) -> list[Fact]:
        """An occasion, by the words people used for it, and one step on: what else answers the
        same question."""
        found = self.search_family_context(about, limit)
        known = {fact.item.id for fact in found}
        for fact in list(found):
            for id in self.traverse(fact.item.id, 1, (Rel.RELATED_TO,)):
                if id not in known:
                    known.add(id)
                    found.append(self.fact(id))
        return found[:limit]

    def _facts(self, nodes: Iterable[Node], limit: int) -> list[Fact]:
        return [self.fact(node.id) for node in list(nodes)[:limit]]


def _newest(nodes: Iterable[Node]) -> list[Node]:
    return sorted(nodes, key=lambda node: node.at, reverse=True)


# --- reading the tables -------------------------------------------------------------------


def for_member(conn: Conn, user_id: str, group_id: str) -> FamilyGraph:
    """What this member may see. 404 for anyone who is not one."""
    group = policy.require_group(conn, user_id, group_id)
    return _build(conn, group, user_id, policy.hidden(conn, user_id))


def for_grandparent(conn: Conn, group_id: str, holder: str | None = None) -> FamilyGraph:
    """What the whole courtyard may see. `holder` is the member whose phone the call is played
    on: they hear nothing of anyone blocked either way, and must still be a member."""
    if holder:
        policy.require_group(conn, holder, group_id)
    group = conn.execute("SELECT * FROM grp WHERE id = ?", (group_id,)).fetchone()
    if group is None:
        raise ApiError(404)
    return _build(conn, group, None, policy.hidden(conn, holder) if holder else set())


def _build(conn: Conn, group, viewer: str | None, hidden: set[str]) -> FamilyGraph:
    gid, now = group["id"], clock.now(group["world_id"])
    graph = FamilyGraph(Node(Kind.GROUP, gid, group["name"]), now, group["tz"])
    people = policy.active_members(conn, gid) - hidden
    marks = ",".join("?" * len(people))
    for row in conn.execute(
        f"SELECT id, name, handle FROM app_user WHERE id IN ({marks})", tuple(people)
    ):
        graph.add(Node(Kind.PERSON, row["id"], row["name"] or row["handle"]))
        graph.link(row["id"], Rel.MEMBER_OF, gid)
    _pictures(conn, graph, viewer, people, clock.iso(now))
    _memories(conn, graph, viewer, people)
    _elder(conn, graph, viewer)
    if viewer:
        _stories(conn, graph, viewer, people)
        _events(conn, graph)
    return graph


def _put(graph: FamilyGraph, node: Node, by: str, rel: Rel) -> None:
    graph.add(node)
    graph.link(by, rel, node.id)
    graph.link(node.id, Rel.BELONGS_TO, graph.group.id)


def _pictures(conn, graph: FamilyGraph, viewer: str | None, people: set[str], now: str) -> None:
    gid = graph.group.id
    marks = ",".join("?" * len(people))
    for row in conn.execute(
        "SELECT m.*, s.description FROM moment m JOIN moment_group g ON g.moment_id = m.id"
        " LEFT JOIN moment_shows s ON s.moment_id = m.id"
        f" WHERE g.group_id = ? AND m.owner_id IN ({marks}) ORDER BY m.created_at DESC LIMIT ?",
        (gid, *people, MOST),
    ).fetchall():
        spoken = "" if row["source"] == "fake" else row["transcript"]  # a sample is not theirs
        node = Node(
            Kind.MOMENT,
            row["id"],
            text=row["caption"] or spoken or "",
            shows=row["description"] or "",
            lang=row["lang"],
            at=row["created_at"],
        )
        _put(graph, node, row["owner_id"], Rel.SHARED)
        if viewer:
            for reply in conn.execute(
                "SELECT DISTINCT user_id FROM moment_reply WHERE moment_id = ? AND group_id = ?",
                (row["id"], gid),
            ):
                graph.link(reply["user_id"], Rel.RESPONDED_TO, row["id"])
    for row in conn.execute(
        "SELECT p.* FROM photo p JOIN photo_group g ON g.photo_id = p.id"
        f" WHERE g.group_id = ? AND p.owner_id IN ({marks}) AND p.no_reuse = 0"
        " AND p.release_at <= ? AND p.expires_at > ? ORDER BY p.created_at DESC LIMIT ?",
        (gid, *people, now, now, MOST),
    ).fetchall():
        if viewer and not _opened(conn, viewer, row):
            continue
        node = Node(
            Kind.PHOTO,
            row["id"],
            text=row["caption"] or "",
            shows=row["description"] or "",
            lang=row["caption_lang"] or "en",
            at=row["release_at"],
        )
        _put(graph, node, row["owner_id"], Rel.SHARED)


def _opened(conn: Conn, viewer: str, photo) -> bool:
    """A peek opens once. Until then even its words stay a surprise."""
    if photo["owner_id"] == viewer:
        return True
    seen = conn.execute(
        "SELECT 1 FROM photo_view WHERE photo_id = ? AND viewer_id = ? AND opened_at IS NOT NULL",
        (photo["id"], viewer),
    ).fetchone()
    return seen is not None and policy.can_see(conn, viewer, "photo", photo["id"])


def _memories(conn: Conn, graph: FamilyGraph, viewer: str | None, people: set[str]) -> None:
    gid = graph.group.id
    if viewer:
        rows = memories.visible(conn, viewer, gid, False)[:MOST]
        rows += memories.visible(conn, viewer, gid, False, replies=True)[:MOST]
    else:
        rows = conn.execute(
            "SELECT * FROM memory WHERE group_id = ? AND visibility = 'group'"
            " AND reply_to IS NULL ORDER BY created_at DESC LIMIT ?",
            (gid, MOST),
        ).fetchall()
    rows = [r for r in rows if r["author_id"] in people and r["state"] == "ready"]
    asked = defaultdict(list)
    for row in rows:
        sample = row["kind"] == "voice" and row["source"] == "fake"
        node = Node(
            Kind.MEMORY,
            row["id"],
            row["title"] or row["question"],
            "" if sample else row["transcript"] or row["text"],
            lang=row["lang"],
            at=row["created_at"],
        )
        _put(graph, node, row["author_id"], Rel.AUTHORED)
        if row["question"]:
            asked[row["question"]].append(row["id"])
        if row["reply_to"] is None and row["visibility"] == "group":
            graph.link(row["id"], Rel.ADDRESSED_TO, gid)
        elif row["visibility"] == "selected" and viewer:
            # Only its author is told who else was chosen.
            mine = row["author_id"] == viewer
            chosen = conn.execute("SELECT user_id FROM memory_to WHERE memory_id = ?", (row["id"],))
            for to in chosen.fetchall():
                if mine or to["user_id"] == viewer:
                    graph.link(row["id"], Rel.ADDRESSED_TO, to["user_id"])
    for row in rows:
        if row["reply_to"]:
            graph.link(row["id"], Rel.RESPONDED_TO, row["reply_to"])
    for ids in asked.values():
        for id in ids[1:]:
            graph.link(ids[0], Rel.RELATED_TO, id)


def _elder(conn: Conn, graph: FamilyGraph, viewer: str | None) -> None:
    """The grandparent is one of the family. Never their number, nor how a call went."""
    gid = graph.group.id
    elder = conn.execute("SELECT * FROM elder WHERE group_id = ?", (gid,)).fetchone()
    if elder is None:
        return
    graph.add(Node(Kind.PERSON, elder["id"], elder["name"], lang=elder["lang"]))
    graph.link(elder["id"], Rel.MEMBER_OF, gid)
    graph.elder = elder["id"]
    for row in conn.execute(
        "SELECT * FROM elder_note WHERE group_id = ? AND elder_id = ?"
        " ORDER BY created_at DESC LIMIT ?",
        (gid, elder["id"], MOST),
    ).fetchall():
        node = Node(
            Kind.ELDER_NOTE,
            row["id"],
            text=row["text"],
            lang=row["lang"] or elder["lang"],
            at=row["created_at"],
        )
        _put(graph, node, elder["id"], Rel.AUTHORED)
        graph.link(row["id"], Rel.ADDRESSED_TO, gid)
    if elders.wants_call(conn, elder):
        said = elders.call_time(conn, elder["id"]) or {"text": "", "lang": None}
        id = f"call_request:{elder['id']}"
        graph.add(Node(Kind.EVENT, id, "call_request", said["text"], lang=said["lang"] or "en"))
        graph.link(id, Rel.BELONGS_TO, gid)
        graph.link(id, Rel.ABOUT, elder["id"])
        who = elders.call_who(conn, elder["id"])
        # Another member is not told whom they asked for: that would point at one person.
        named = who and viewer in (None, who) and who in graph.nodes
        graph.link(id, Rel.ADDRESSED_TO, who if named else gid)


def _stories(conn: Conn, graph: FamilyGraph, viewer: str, people: set[str]) -> None:
    """This week's answers: their own, and those delivered to them and unlocked."""
    rows = conn.execute(
        "SELECT s.* FROM story s WHERE (s.author_id = ? AND s.scope = 'all') OR s.id IN"
        " (SELECT story_id FROM story_delivery WHERE viewer_id = ?)"
        " ORDER BY s.created_at DESC LIMIT ?",
        (viewer, viewer, MOST),
    ).fetchall()
    for row in rows:
        if row["author_id"] not in people or not policy.can_see(conn, viewer, "story", row["id"]):
            continue
        node = Node(
            Kind.STORY,
            row["id"],
            text=row["text"],
            lang=row["lang"] or "en",
            at=row["created_at"],
        )
        graph.add(node)
        graph.link(row["author_id"], Rel.AUTHORED, row["id"])
        if row["author_id"] != viewer:
            graph.link(row["id"], Rel.ADDRESSED_TO, viewer)


def _events(conn: Conn, graph: FamilyGraph) -> None:
    """What the courtyard did together, once a day. Who took part is never known."""
    for row in conn.execute(
        "SELECT kind, local_date, MAX(created_at) AS at FROM event WHERE group_id = ?"
        " AND kind IN ('call', 'stage', 'bloom') GROUP BY kind, local_date"
        " ORDER BY at DESC LIMIT ?",
        (graph.group.id, MOST),
    ).fetchall():
        id = f"{row['kind']}:{row['local_date']}"
        graph.add(Node(Kind.EVENT, id, row["kind"], at=row["at"] or ""))
        graph.link(id, Rel.BELONGS_TO, graph.group.id)
