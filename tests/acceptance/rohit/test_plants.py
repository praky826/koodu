"""Which plant a courtyard grows, and the pot that is growing now."""

import json

import pytest
from helpers import rows
from koodu import db, species, tulsi


def mine(user, group):
    return next(p for p in user.client.get("/api/tulsi").json() if p["group_id"] == group["id"])


def put_pots(group, *points):
    pots = [{"g": g, "stem": 0, "leaf": 0, "branch": 0, "wood": 0} for g in points]
    with db.write() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO tulsi(group_id, pots_json, stage, water, last_date, started)"
            " VALUES (?, ?, 4, 100, '2026-01-01', '2026-01-01')",
            (group["id"], json.dumps({"seed": 5, "pots": pots})),
        )


def test_a_new_pot_shows_its_own_stage(make_user, make_group):
    amma = make_user("Amma")
    group = make_group(amma)
    put_pots(group, 810, 40)  # saved with the old pot's stage, as before the fix
    seen = mine(amma, group)
    assert seen["stage"] == 1 and len(seen["pots"]) == 2
    with db.read() as conn:
        assert tulsi.best_stage(conn, group["id"]) == 4


def test_a_full_pot_makes_room_and_nothing_locks_again(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, "Home", members=[appa])
    put_pots(group, 800)
    with db.write() as conn:
        tulsi.add(conn, group["id"], appa.id, "quest")
        told = tulsi.add(conn, group["id"], amma.id, "quest")
    assert told["new_pot"] and not told["new_stage"]
    seen = mine(amma, group)
    assert [seen["day"], seen["stage"], len(seen["pots"]), seen["pots"][0]["day"]] == [1, 0, 2, 30]
    asked = amma.client.get(f"/api/memories/question?g={group['id']}&depth=2").json()
    assert asked["open"] == [True, True, True]


def test_new_pot_reaches_new_stages_again(make_user, make_group):
    amma = make_user("Amma")
    group = make_group(amma)
    put_pots(group, 900, 89)
    with db.write() as conn:
        assert tulsi.add(conn, group["id"], amma.id, "quest")["new_stage"]
    assert mine(amma, group)["stage"] == 2


def test_a_courtyard_from_before_keeps_its_tulsi(make_user, make_group):
    amma = make_user("Amma")
    group = make_group(amma)
    seen = mine(amma, group)
    assert (seen["species"], seen["chosen"]) == ("tulsi", False)
    assert rows("SELECT * FROM group_plant_profile") == []


@pytest.mark.parametrize("kind", list(species.SPECIES))
def test_changing_the_plant_keeps_all_growth(make_user, make_group, kind):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, "Home", members=[appa])
    put_pots(group, 820, 260)
    before = mine(amma, group)
    path = f"/api/groups/{group['id']}/plant/choice"
    assert amma.client.put(path, json={"species": kind}).status_code == 200
    after = mine(appa, group)
    assert after["species"] == kind and after["species_name"] == species.SPECIES[kind][0]
    for same in ("day", "stage", "progress", "pots", "seed", "blooming"):
        assert after[same] == before[same]


def test_only_the_maker_chooses_and_the_others_hear(make_user, make_group):
    amma, appa, stranger = make_user("Amma"), make_user("Appa"), make_user("Stranger")
    group = make_group(amma, "Home", members=[appa])
    path = f"/api/groups/{group['id']}/plant/choice"
    assert appa.client.put(path, json={"species": "pothos"}).status_code == 403
    assert stranger.client.get(path).status_code == 404
    assert amma.client.put(path, json={"species": "cactus"}).status_code == 400
    amma.client.put(path, json={"species": "pothos"})
    told = rows("SELECT user_id, vars_json FROM push_item WHERE kind = 'plant'")
    assert [t["user_id"] for t in told] == [appa.id]
    line = appa.client.get(f"/api/groups/{group['id']}/journal").json()["items"]
    assert [i["by"] for i in line if i["kind"] == "plant"] == [None]
    assert "selected_by" not in json.dumps(appa.client.get(path).json())


@pytest.mark.parametrize("kind", species.GROUP_TYPES)
def test_every_kind_of_group_works(make_user, kind):
    amma = make_user("Amma")
    group = amma.client.post("/api/groups", json={"name": "Us", "type": kind}).json()
    choice = amma.client.get(f"/api/groups/{group['id']}/plant/choice").json()
    assert choice["recommended"] in species.SPECIES and choice["may_choose"]
    assert amma.client.get(f"/api/groups/{group['id']}/quest").json()["title"]
    assert len(amma.client.get(f"/api/groups/{group['id']}/tasks").json()) > 0
