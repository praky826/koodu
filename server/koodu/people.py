"""A person as others in their courtyards see them: a photo, and what the viewer calls them."""

from __future__ import annotations

from koodu import policy
from koodu.db import Conn

# Where a language has several words for one English one: दादी and नानी, சித்தி and பெரியம்மா.
_FINER = {
    "grandmother": "fathers_mother mothers_mother",
    "grandfather": "fathers_father mothers_father",
    "aunt": (
        "fathers_sister mothers_sister mothers_elder_sister mothers_younger_sister"
        " fathers_elder_brothers_wife fathers_younger_brothers_wife mothers_brothers_wife"
    ),
    "uncle": (
        "fathers_elder_brother fathers_younger_brother mothers_brother"
        " fathers_sisters_husband mothers_sisters_husband"
    ),
    "sister_in_law": "elder_brothers_wife husbands_sister wifes_sister",
    "brother_in_law": "sisters_husband husbands_brother wifes_brother",
    "niece": "brothers_daughter sisters_daughter",
    "nephew": "brothers_son sisters_son",
    "granddaughter": "sons_daughter daughters_daughter",
    "grandson": "sons_son daughters_son",
}
GENERAL = {fine: kin for kin, many in _FINER.items() for fine in many.split()}
# What someone in a family courtyard can be to a viewer, eldest first. "relative" is anything
# else, which the viewer's own word then names. The same names as web/.../courtyard/relations.ts.
KIN = (
    *"grandmother grandfather mother father mother_in_law father_in_law aunt uncle".split(),
    *"elder_sister elder_brother younger_sister younger_brother wife husband".split(),
    *"sister_in_law brother_in_law cousin daughter son daughter_in_law son_in_law".split(),
    *"niece nephew granddaughter grandson relative".split(),
    *GENERAL,
)
FAMILY = "family"  # the one kind of courtyard where anyone is asked, or shown, a relation


def photo_url(conn: Conn, user_id: str) -> str | None:
    row = conn.execute("SELECT version FROM avatar WHERE user_id = ?", (user_id,)).fetchone()
    return f"/api/people/{user_id}/photo?v={row['version']}" if row else None


def in_family(conn: Conn, viewer_id: str) -> dict[str, list[str]]:
    """{person: the family courtyards they share with the viewer}. Only there are they more than
    a name to each other: among friends nobody is asked who someone is."""
    out: dict[str, list[str]] = {}
    for row in conn.execute(
        "SELECT g.id FROM grp g JOIN member m ON m.group_id = g.id WHERE g.type = ?"
        " AND m.user_id = ? AND m.left_at IS NULL AND m.removed = 0 ORDER BY g.id",
        (FAMILY, viewer_id),
    ).fetchall():
        for person in policy.recipients(conn, viewer_id, [row["id"]]):
            out.setdefault(person, []).append(row["id"])
    return out


def mine(conn: Conn, viewer_id: str) -> dict[str, dict]:
    """The viewer's own {person: {"called": "Paati", "kin": "grandmother"}}. Nobody else is ever
    shown it. `kin` is None before they were asked, and "" when they left it open."""
    out: dict[str, dict] = {}
    for row in conn.execute("SELECT * FROM called WHERE user_id = ?", (viewer_id,)):
        out[row["person_id"]] = {"called": row["word"], "kin": None}
    for row in conn.execute("SELECT * FROM kin WHERE user_id = ?", (viewer_id,)):
        out.setdefault(row["person_id"], {"called": None})["kin"] = row["kin"]
    return out


NOBODY = {"called": None, "kin": None}


def in_group(conn: Conn, viewer_id: str, group) -> dict[str, dict]:
    """The same, for one courtyard: nothing outside a family."""
    return mine(conn, viewer_id) if group["type"] == FAMILY else {}
