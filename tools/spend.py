"""Print what has been spent on Sarvam, by feature, from the app's ledger.

    uv run python tools/spend.py

Reads KOODU_DATA (environment or .env). Held amounts count: their result is not known.
"""

from __future__ import annotations

import sqlite3
from pathlib import Path

from koodu import config
from koodu.ai.spend import CAPS, GLOBAL_CAP, RUPEE


def main() -> None:
    data = Path(config.read_env().get("KOODU_DATA", "").strip() or "./data")
    path = (data if data.is_absolute() else config.ROOT / data) / "koodu.db"
    if not path.is_file():
        print(f"No ledger yet: {path} does not exist.")
        return
    conn = sqlite3.connect(path)
    try:
        found = conn.execute(
            "SELECT feature, sum(micro_inr) FROM ai_spend WHERE state != 'released'"
            " GROUP BY feature ORDER BY feature"
        ).fetchall()
    finally:
        conn.close()
    total = 0
    for feature, micro in found:
        total += micro
        cap = f" of Rs {CAPS[feature]}" if feature in CAPS else ""
        print(f"{feature:<16} Rs {micro / RUPEE:.2f}{cap}")
    print(f"{'total':<16} Rs {total / RUPEE:.2f} of Rs {GLOBAL_CAP}")


if __name__ == "__main__":
    main()
