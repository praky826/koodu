"""Weekly wraps hold only what the group could already see, and forget what is deleted."""

import pytest
from koodu import clock, db


@pytest.fixture
def week(make_user, make_group, seed, fake_clock, tick):
    """A finished week with a loved moment, a shared memory and a private one."""
    amma, appa, out = make_user("Amma"), make_user("Appa"), make_user("Other")
    group = make_group(amma, members=[appa])
    now = clock.iso(clock.now())
    for id, caption in (("m1", "Map shaped dosa"), ("m2", "Terrace at dusk")):
        seed("moment", id=id, owner_id=amma.id, file=f"kept/{id}", caption=caption, created_at=now)
        seed("moment_group", moment_id=id, group_id=group["id"])
    seed("moment_react", moment_id="m1", user_id=appa.id, kind="laugh")
    for id, seen, text in (
        ("s1", "group", "We took the night train"),
        ("s2", "private", "Nobody knows I failed maths, and this is a long secret"),
        ("s3", "selected", "Only for Appa, a longer secret about the surprise party"),
    ):
        seed(
            "memory", id=id, author_id=amma.id, group_id=group["id"], text=text, title=text[:12],
            visibility=seen, created_at=now,
        )  # fmt: skip
    fake_clock.advance(days=4)
    tick()
    return amma, appa, out, group["id"]


def test_nothing_private_and_no_names_of_who_reacted(week):
    amma, appa, out, g = week
    assert any(w["ready"] and w["title"] for w in amma.client.get("/api/wraps").json())
    seen = amma.client.get(f"/api/groups/{g}/wrap-story")
    assert seen.status_code == 200, seen.text
    slides = {s["id"]: s for s in seen.json()["slides"]}
    assert slides["story"]["line"] == "We took the night train"
    assert slides["laughs"]["caption"] == "Map shaped dosa"
    assert "secret" not in seen.text and "Appa" not in seen.text
    with db.read() as conn:
        assert "secret" not in conn.execute("SELECT story_json FROM wrap_story").fetchone()[0]
    assert out.client.get(f"/api/groups/{g}/wrap-story").status_code == 404
    word = f"/api/words/wrap/{g}:{seen.json()['week_start']}:laughs"
    assert amma.client.get(word).status_code == 200
    assert out.client.get(word).status_code == 404


def test_almost_missed_is_the_viewers_own(week, seed):
    amma, appa, _, g = week
    url = f"/api/groups/{g}/wrap-story"
    ids = [s["id"] for s in appa.client.get(url).json()["slides"]]
    assert "missed" in ids
    assert "missed" not in [s["id"] for s in amma.client.get(url).json()["slides"]]
    seed("moment_seen", moment_id="m2", user_id=appa.id)
    assert "missed" not in [s["id"] for s in appa.client.get(url).json()["slides"]]


def test_taken_back_things_leave_the_wrap(week):
    amma, appa, _, g = week
    url = f"/api/groups/{g}/wrap-story"
    assert "dosa" in appa.client.get(url).text
    with db.write() as conn:
        conn.execute("DELETE FROM moment WHERE id = 'm1'")
        conn.execute("UPDATE memory SET visibility = 'private' WHERE id = 's1'")
    after = appa.client.get(url).text
    assert "dosa" not in after and "night train" not in after
    with db.read() as conn:
        kept = conn.execute("SELECT story_json FROM wrap_story").fetchone()
    assert kept is None or "dosa" not in kept[0]
