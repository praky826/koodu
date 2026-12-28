"""A family with things to ask about, for the graph, the agent and the photo questions."""

import io
import json
import uuid
from types import SimpleNamespace

from helpers import add_elder, run
from koodu import db
from koodu.features.elder import family_graph
from PIL import Image


def picture(shade=70) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (40, 30), (90, 140, shade)).save(out, "JPEG")
    return out.getvalue()


def share(who, *groups, caption="", **extra) -> str:
    data = {"client_id": str(uuid.uuid4()), "group_ids": [g["id"] for g in groups], **extra}
    sent = who.client.post(
        "/api/moments",
        data=data | ({"caption": caption} if caption else {}),
        files={"image": ("a.jpg", picture(), "image/jpeg")},
    )
    assert sent.status_code == 200, sent.text
    return sent.json()["id"]


def tell(who, group, text, visibility="group", to=(), **extra) -> str:
    sent = who.client.post(
        "/api/memories",
        data={
            "g": group["id"],
            "client_id": str(uuid.uuid4()),
            "kind": "text",
            "text": text,
            "visibility": visibility,
            "to": json.dumps(list(to)),
            "lang": "en",
            **extra,
        },
    )
    assert sent.status_code == 200, sent.text
    return sent.json()["id"]


def for_ajji(group, holder=None) -> family_graph.FamilyGraph:
    with db.read() as conn:
        return family_graph.for_grandparent(conn, group["id"], holder.id if holder else None)


def for_member(user, group) -> family_graph.FamilyGraph:
    with db.read() as conn:
        return family_graph.for_member(conn, user.id, group["id"])


def a_family(make_user, make_group, fake_clock) -> SimpleNamespace:
    """Yesterday Ananya shared a birthday photo; today Arjun and Ananya shared more."""
    ananya, arjun, meera = make_user("Ananya"), make_user("Arjun"), make_user("Meera")
    group = make_group(ananya, members=[arjun, meera])
    assert add_elder(ananya, group).status_code == 200
    run("UPDATE elder SET consent = 'yes' WHERE group_id = ?", group["id"])
    birthday = share(ananya, group, caption="Birthday cake with four candles")
    fake_clock.advance(days=1)
    exams = tell(ananya, group, "College exams are over and I slept for ten hours.")
    fake_clock.advance(60)
    cricket = share(arjun, group, caption="Cricket on the terrace")
    fake_clock.advance(60)
    garden = share(ananya, group, caption="Tomatoes from the balcony")
    return SimpleNamespace(
        ananya=ananya,
        arjun=arjun,
        meera=meera,
        group=group,
        birthday=birthday,
        exams=exams,
        cricket=cricket,
        garden=garden,
    )
