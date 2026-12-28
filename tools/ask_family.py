"""Put the invented family of eval/ask into a running local app, to try Ask Koodu by hand.

    uv run python tools/ask_family.py            # the app on http://localhost:8000
    uv run python tools/ask_family.py --url http://ask.localhost:8009

It uses the app's own API, so what it makes is what people would make: six accounts, one
courtyard and 40 echoes. With real AI on, reading the echoes costs about ₹3. The PINs are
random and are written only to ask-family.txt in the app's data folder, which git ignores.
"""

from __future__ import annotations

import argparse
import secrets
import sys
import uuid
from pathlib import Path
from urllib.parse import urlsplit

import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "eval" / "ask"))
sys.stdout.reconfigure(encoding="utf-8")

import family  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--url", default="http://localhost:8000")
    parser.add_argument("--out", type=Path, default=ROOT / "data" / "ask-family.txt")
    args = parser.parse_args()
    host = urlsplit(args.url).hostname or ""
    if host not in ("localhost", "127.0.0.1") and not host.endswith(".localhost"):
        sys.exit("Only for an app on this computer.")
    if args.out.exists():
        sys.exit(f"Already made: the sign-in details are in {args.out}")

    people, lines = {}, []
    tail = secrets.token_hex(2)
    # Said here because not every system resolves names under .localhost.
    port = urlsplit(args.url).port or 80
    for id, name in family.MEMBERS.items():
        client = httpx.Client(
            base_url=f"http://127.0.0.1:{port}/api",
            headers={"Origin": args.url, "Host": urlsplit(args.url).netloc},
            timeout=60,
        )
        pin = f"{secrets.randbelow(900_000) + 100_000}"
        account = {"handle": f"{id}_{tail}", "pin": pin, "lang": "en", "tz": "Asia/Kolkata"}
        _ok(client.post("/auth/signup", json=account | {"adult": True}))
        _ok(client.patch("/me", json={"name": name, "setup_done": True}))
        people[id] = client
        lines.append(f"{name}: handle {id}_{tail}, PIN {pin}")
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(f"{args.url}\n" + "\n".join(lines) + "\n", encoding="utf-8")

    owner = people[family.ASKER]
    group = _ok(owner.post("/groups", json={"name": "Namma Kudumbam", "type": "family"}))
    link = _ok(owner.post(f"/groups/{group['id']}/invites"))["url"].rsplit("/", 1)[1]
    for id, client in people.items():
        if id != family.ASKER:
            _ok(client.post(f"/invites/{link}/accept"))
    for _, by, lang, told, *seen in family.ECHOES:
        body = {
            "g": group["id"],
            "client_id": str(uuid.uuid4()),
            "kind": "text",
            "text": told,
            "lang": lang,
            "visibility": seen[0] if seen else "group",
        }
        _ok(people[by].post("/memories", data=body))
    print(f"Made. Sign-in details: {args.out}")


def _ok(response: httpx.Response):
    if response.status_code >= 300:
        sys.exit(f"{response.request.url.path} answered {response.status_code}: {response.text}")
    return response.json() if response.content else None


if __name__ == "__main__":
    main()
