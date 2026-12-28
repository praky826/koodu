"""Make the manual test setup: Meena, a second member, three groups, Ajji and a few photos.

    ./dev.sh                       # in one terminal
    uv run python tools/meena.py --meena-pin NNNNNN --ravi-pin NNNNNN

It uses the running app's own API, so what it makes is what a person would make. It makes
it once: with the accounts already there, it says so and changes nothing. No PIN and no
phone number is kept in this file; you give the PINs, and it asks for Ajji's number.
"""

from __future__ import annotations

import argparse
import io
import sys
import time
import uuid

import httpx
from PIL import Image, ImageDraw

DUMMY = "+915550000001"  # used when no number is typed; it rings nobody
GROUPS = (("Family", "family"), ("College friends", "college"), ("Cousins", "cousins"))


def picture(what: str) -> bytes:
    """A simple drawing, so the photos can be told apart."""
    image = Image.new("RGB", (900, 900), "#f4ead8")
    draw = ImageDraw.Draw(image)
    if what == "dosa":
        draw.ellipse((100, 250, 800, 750), fill="#dddddd")
        draw.polygon([(180, 600), (720, 420), (640, 640)], fill="#d99a3d")
    elif what == "walk":
        draw.rectangle((0, 600, 900, 900), fill="#5c8a4a")
        for x in (180, 450, 720):
            draw.rectangle((x - 20, 420, x + 20, 640), fill="#7a5230")
            draw.ellipse((x - 120, 220, x + 120, 460), fill="#2f6b3a")
    else:  # a red t-shirt, with no caption, for the picture model to describe
        shirt = [
            (300, 200),
            (390, 170),
            (450, 230),
            (510, 170),
            (600, 200),
            (760, 330),
            (670, 430),
            (610, 380),
            (610, 750),
            (290, 750),
            (290, 380),
            (230, 430),
            (140, 330),
        ]
        draw.polygon(shirt, fill="#c0392b")
    out = io.BytesIO()
    image.save(out, "JPEG", quality=90)
    return out.getvalue()


def client(url: str) -> httpx.Client:
    return httpx.Client(base_url=f"{url}/api", headers={"Origin": url}, timeout=60)


def ok(response: httpx.Response) -> httpx.Response:
    if response.status_code >= 400:
        sys.exit(f"{response.request.method} {response.request.url.path}: {response.text}")
    return response


def account(url: str, handle: str, pin: str, name: str) -> httpx.Client:
    who = client(url)
    body = {"handle": handle, "pin": pin, "adult": True}
    made = who.post("/auth/signup", json=body)
    if made.status_code == 409:
        sys.exit(f"@{handle} already exists, so nothing was changed. Sign in with its PIN.")
    ok(made)
    ok(who.patch("/me", json={"name": name, "setup_done": True}))
    return who


def main() -> None:
    args = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    args.add_argument("--url", default="http://localhost:8000")
    args.add_argument("--meena-pin", required=True, help="6 digits")
    args.add_argument("--ravi-pin", required=True, help="6 digits")
    args = args.parse_args()
    url = args.url.rstrip("/")

    print("Ajji's button phone number (Enter for a dummy one): ", end="", flush=True)
    phone = sys.stdin.readline().strip() or DUMMY

    try:
        meena = account(url, "meena", args.meena_pin, "Meena")
    except httpx.ConnectError:
        sys.exit(f"Nothing is answering at {url}. Start the app with ./dev.sh first.")
    ravi = account(url, "ravi_test", args.ravi_pin, "Ravi")

    ids = {}
    for name, kind in GROUPS:
        ids[name] = ok(meena.post("/groups", json={"name": name, "type": kind})).json()["id"]
        link = ok(meena.post(f"/groups/{ids[name]}/invites")).json()["url"]
        ok(ravi.post(f"/invites/{link.rsplit('/', 1)[1]}/accept"))
    family = ids["Family"]

    ajji = {"name": "Ajji", "phone": phone, "lang": "kn", "asked": True}
    ok(meena.post(f"/groups/{family}/elder", json=ajji))

    for who, what, caption in (
        (meena, "dosa", "Hot dosas"),
        (ravi, "walk", "Evening walk at Lalbagh"),
        (ravi, "shirt", ""),
    ):
        form = {"client_id": uuid.uuid4().hex, "kind": "snap", "group_id": family}
        if caption:
            form["caption"] = caption
        ok(who.post("/photos", data=form, files={"file": (f"{what}.jpg", picture(what))}))
    time.sleep(7)  # photos count as sent once the few seconds for undo have passed

    print("Made: Meena (@meena), Ravi (@ravi_test), three groups with both of them,")
    print("Ajji (Kannada) in Family, and three photos in Family.")


if __name__ == "__main__":
    main()
