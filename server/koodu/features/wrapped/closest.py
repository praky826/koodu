"""Who the viewer is closest with, as the echoes of the courtyard tell it. Theirs alone.

It is worked out from the family map (features/ask/graph.py) each time it is shown, and never
stored, counted elsewhere or told to anyone. Only echoes told to the whole courtyard count, by
people who said that Koodu may read theirs: a private echo, or one for chosen people, changes
nothing here, not even for its own author.
"""

from __future__ import annotations

from koodu import policy
from koodu.db import Conn
from koodu.features.ask.graph import Graph

TOLD = 3  # one of the two tells about the other
NAMED = 1  # someone else tells about both
FEWEST = 2  # echoes: one alone is too little to say "closest"
ALSO = 2


def _shared(graph: Graph, end: str) -> set[str]:
    """The echoes told to everyone by then. A reply is as open as the echo it answers."""
    out = set()
    for id, row in graph.echoes.items():
        above = graph.open.get(row["reply_to"]) if row["reply_to"] else row
        if above and above["visibility"] == "group" and row["created_at"] <= end:
            out.add(id)
    return out


def find(conn: Conn, user_id: str, group_id: str, end: str) -> dict | None:
    """{"person", "n", "also", "echo"} or None, when the echoes say too little."""
    graph = Graph(conn, user_id, group_id)
    shared = _shared(graph, end)
    named: dict[str, set[str]] = {}
    ids: dict[str, set[str]] = {}
    for entity in graph.entities.values():
        if entity.user_id:
            named.setdefault(entity.user_id, set()).update(entity.echoes & shared)
            ids.setdefault(entity.user_id, set()).add(entity.id)
    mine = named.get(user_id, set())
    ranked = []
    others = policy.active_members(conn, group_id) - policy.hidden(conn, user_id) - {user_id}
    for person in others:
        both = mine & named.get(person, set())
        if not both:
            continue
        told = [id for id in both if graph.echoes[id]["author_id"] in (user_id, person)]
        score = TOLD * len(told) + NAMED * (len(both) - len(told))
        latest = max(graph.echoes[id]["created_at"] for id in both)
        ranked.append((score, latest, person, both))
    ranked.sort(key=lambda one: one[:3], reverse=True)
    first = next((one for one in ranked if len(one[3]) >= FEWEST), None)
    if first is None:
        return None
    _, _, person, both = first

    def worth(id: str) -> tuple:
        """What the other one told says most, then what the viewer told, then the newest."""
        row = graph.echoes[id]
        return row["author_id"] == person, row["author_id"] == user_id, row["created_at"]

    echo = max(both, key=worth)
    ends = ids[user_id] | ids[person]
    quote = next((f.quote for f in graph.facts if f.memory_id == echo and {f.a, f.b} & ends), None)
    row = graph.echoes[echo]
    return {
        "person": {"id": person, "name": graph.people[person]},
        "n": len(both),
        "also": [{"id": id, "name": graph.people[id]} for _, _, id, _ in ranked if id != person][
            :ALSO
        ],
        "echo": {
            "id": row["reply_to"] or echo,
            "by": graph.author(echo),
            "quote": quote or row["title"] or graph.text(echo),
            "lang": row["lang"],
        },
    }
