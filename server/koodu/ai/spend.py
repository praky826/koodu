"""Spend guard (CONTRACTS 5). This is the fake that always accepts; T5 builds the real one."""

from __future__ import annotations

from koodu.ids import new_id


def hold(feature: str, micro_inr: int, ctx) -> str | None:
    """An id to settle later, or None when refused."""
    return new_id()


def settle(id: str, micro_inr: int) -> None:
    """Set the real cost; 0 releases the hold."""
