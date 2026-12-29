"""The timeline: scenes and echoes by month, and nothing that is not for everyone."""

import json
from datetime import timedelta

from koodu.features.moments import view
from test_journal import tell
from test_moments import share


def months(who, group):
    return who.client.get(f"/api/groups/{group['id']}/timeline").json()


def month(who, group, key):
    return who.client.get(f"/api/groups/{group['id']}/timeline/{key}").json()


def test_months_hold_scenes_and_echoes_together(make_user, make_group, fake_clock):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    first = tell(amma, group, "The blue scooter")
    fake_clock.advance(minutes=5)
    scene = share(appa, [group], caption="Dosa").json()["id"]
    # 31 December, 19:00 in London, is already the new year in India.
    fake_clock.advance(timedelta(days=8, hours=12, minutes=25).total_seconds())
    late = tell(appa, group, "Happy new year")

    assert months(amma, group) == [
        {"month": "2027-01", "scenes": 0, "echoes": 1},
        {"month": "2026-12", "scenes": 1, "echoes": 1},
    ]
    assert [i["id"] for i in month(amma, group, "2027-01")] == [f"memory:{late}"]
    december = month(amma, group, "2026-12")
    assert [i["id"] for i in december] == [f"moment:{scene}", f"memory:{first}"]
    assert december[0]["moment"]["caption"] == "Dosa" and not december[0]["mine"]
    assert december[1]["memory"]["words"] == "The blue scooter" and december[1]["mine"]
    assert month(amma, group, "2026-11") == []


def test_only_what_everyone_may_see(make_user, make_group):
    amma, appa, asha = make_user("Amma"), make_user("Appa"), make_user("Asha")
    group, other = make_group(amma, members=[appa, asha]), make_group(amma, "Friends", "friends")
    story = tell(amma, group, "For everyone")
    tell(appa, group, "An answer", reply_to=story)
    tell(amma, group, "Only mine", "private")
    tell(amma, group, "For Appa", "selected", to=json.dumps([appa.id]))
    share(amma, [other], caption="Another courtyard")
    # The same for its author, for the one chosen and for everyone else.
    for who in (amma, appa, asha):
        assert months(who, group) == [{"month": "2026-12", "scenes": 0, "echoes": 1}]
        assert [i["id"] for i in month(who, group, "2026-12")] == [f"memory:{story}"]

    assert asha.client.post("/api/blocks", json={"user_id": amma.id}).status_code < 300
    assert months(asha, group) == [] == month(asha, group, "2026-12")

    stranger = make_user("Stranger").client
    assert stranger.get(f"/api/groups/{group['id']}/timeline").status_code == 404
    assert stranger.get(f"/api/groups/{group['id']}/timeline/2026-12").status_code == 404
    assert amma.client.get(f"/api/groups/{group['id']}/timeline/2026-13").status_code in (400, 422)


def test_an_old_scene_opens_among_its_neighbours(make_user, make_group, fake_clock, monkeypatch):
    monkeypatch.setattr(view, "MOST", 4)
    amma = make_user("Amma")
    group = make_group(amma)
    ids = []
    for n in range(10):
        ids.append(share(amma, [group], client_id=f"n{n}").json()["id"])
        fake_clock.advance(minutes=1)
    path = f"/api/groups/{group['id']}/moments"

    def got(**ask):
        return [one["id"] for one in amma.client.get(path, params=ask).json()]

    newest = ids[::-1]
    assert got() == got(at="gone") == got(at=newest[2]) == newest[:4]
    assert got(at=newest[4]) == newest[2:6]
    assert got(at=newest[9]) == newest[7:]
