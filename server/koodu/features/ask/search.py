"""Finding echoes by meaning and by word, among the ones the viewer may see.

A few hundred echoes at most, so every one is compared: no index to keep in step.
"""

from __future__ import annotations

import array
import math

from koodu.ai import words
from koodu.features.ask.graph import Graph

# How much shared words count beside meaning. As much as meaning was too much: everything Amma
# told "has the word" Amma. This found most on the three invented families (29 Dec 2026).
WORDS = 0.3


class Finder:
    def __init__(self, graph: Graph):
        self.graph = graph
        self.docs = {
            id: words.terms(
                " ".join((row["title"], row["question"], graph.author(id), graph.text(id)))
            )
            for id, row in graph.echoes.items()
            if graph.text(id).strip() and not (row["kind"] == "voice" and row["source"] == "fake")
        }
        self._weight: dict[str, float] = {}

    def weight(self, term: str) -> float:
        """A word that few echoes use says more."""
        if term not in self._weight:
            having = sum(any(words.same(term, w) for w in doc) for doc in self.docs.values())
            self._weight[term] = math.log(1 + (len(self.docs) + 1) / (having + 1))
        return self._weight[term]

    def covers(self, wanted: list[str], id: str) -> set[str]:
        return {t for t in wanted if any(words.same(t, w) for w in self.docs.get(id, ()))}

    def share(self, wanted: list[str], covered) -> float:
        whole = sum(self.weight(t) for t in wanted)
        return sum(self.weight(t) for t in covered) / whole if whole else 0.0

    def rank(
        self, query: str, vector: tuple[str, bytes] | None, among=None, least: float = 0.0
    ) -> list[tuple[float, str]]:
        """(score, echo), best first. Mostly by meaning, and by words; an echo that has no vector
        from the same model yet is found by its words alone."""
        wanted = words.terms(query)
        mine = array.array("f", vector[1]) if vector else None
        out = []
        for id in self.docs if among is None else among:
            if id not in self.docs:
                continue
            score = self.share(wanted, self.covers(wanted, id))
            theirs = self.graph.vectors.get(id)
            if mine is not None and theirs and theirs[0] == vector[0]:
                near = math.sumprod(mine, array.array("f", theirs[1]))
                score = (WORDS * score + max(0.0, near)) / (WORDS + 1)
            if score > least:
                out.append((score, id))
        return sorted(out, key=lambda pair: (-pair[0], pair[1]))
