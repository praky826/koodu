"""The plant (R11). Photos, calls and grandparent messages arrive only as plant.add
(CONTRACTS 4)."""

import json
import sqlite3
from datetime import date, timedelta

import pytest
from helpers import listening, local, pushes, rows, run
from koodu import db, migrate, plant
from koodu.features.plant import month, rule

DAY = date(2026, 1, 1)


def state(user, group):
    response = user.client.get(f"/api/groups/{group['id']}/plant")
    assert response.status_code == 200, f"GET /groups/g/plant -> {response.status_code}"
    return response.json()


def points(user, group):
    return sum(pot["g"] for pot in state(user, group)["pots"])


def add(group, user, source="snap"):
    with db.write() as conn:
        plant.add(conn, group["id"], user and user.id, source)


def grown(group, g):
    """A plant that has this many points from days gone by."""
    past = rule.new_state()
    past["pots"][0]["g"] = g
    with db.write() as conn:
        plant.save(conn, group["id"], past)


def play(*days, start=None):
    """Each day is (days since the first, "kind:actor kind ...")."""
    now = start or rule.new_state()
    for n, kinds in days:
        for one in kinds.split():
            kind, _, actor = one.partition(":")
            now = rule.apply(now, DAY + timedelta(days=n), kind, actor or None)
    return now


def total(played):
    return sum(pot["g"] for pot in played["pots"])


# --- the friends' rule ------------------------------------------------------------------------


@pytest.mark.covers("R11")
@pytest.mark.parametrize(
    ("kind", "gives", "lean"),
    [
        ("snap", 8, "leaf"),
        ("instant", 5, "leaf"),
        ("task", 10, "stem"),
        ("call", 15, "branch"),
        ("elder", 10, "wood"),
    ],
)
def test_each_kind_counts_once_a_day(kind, gives, lean):
    once = play((0, kind))
    assert total(once) == 15 + gives and once["pots"][0][lean] == gives
    assert sum(once["pots"][0].values()) == 15 + 2 * gives  # no other way
    assert play((0, f"{kind} {kind} {kind}")) == once
    assert total(play((0, kind), (1, kind))) == 2 * total(once)


@pytest.mark.covers("R11")
def test_a_day_gives_20_to_70_and_90_after_a_quiet_spell():
    everything = "snap:a snap:b instant:a task call elder"
    assert total(play((0, "instant:a"))) == 20
    assert total(play((0, everything))) == 70
    assert total(play((0, "snap:a instant:a task"))) == 38  # one person's best
    first = total(play((0, "task")))
    for quiet, bonus in [(0, 0), (1, 4), (4, 16), (5, 20), (30, 20)]:
        assert total(play((0, "task"), (quiet + 1, everything))) == first + 70 + bonus


@pytest.mark.covers("R11")
def test_two_people_count_for_photos_only():
    alone = total(play((0, "snap:a instant:a")))
    assert total(play((0, "snap:a instant:b"))) == alone + 7
    assert total(play((0, "snap:a instant:b snap:c"))) == alone + 7  # once
    # A task gives the same whoever did it, so nobody can work out who did not.
    assert play((0, "task:a task:b")) == play((0, "task:a"))


@pytest.mark.covers("R11")
@pytest.mark.parametrize(
    ("g", "stage"),
    [(0, 0), (1, 1), (89, 1), (90, 2), (249, 2), (250, 3), (499, 3), (500, 4), (2000, 4)],
)
def test_where_each_stage_begins(g, stage):
    plant_now = rule.new_state()
    plant_now["pots"][0]["g"] = g
    assert rule.stage(plant_now) == stage


@pytest.mark.covers("R11")
def test_a_full_pot_gets_a_seedling_on_the_next_active_day():
    full = rule.new_state()
    full["pots"][0]["g"] = 790
    same_day = play((0, "task"), (0, "call"), start=full)
    assert [pot["g"] for pot in same_day["pots"]] == [830]  # that day stays in its pot
    after = play((1, "snap:a"), start=same_day)
    assert [pot["g"] for pot in after["pots"]] == [830, 23]
    assert rule.stage(after) == 4  # the highest ever reached


@pytest.mark.covers("R11")
def test_it_never_shrinks():
    now, before = rule.new_state(), 0
    kinds = ["snap:a", "task", "call", "instant:b", "elder", "snap:b"]
    for n in range(120):
        now = play((n * 3 // 2, kinds[n % 6]), start=now)
        assert total(now) >= before
        before = total(now)
    assert len(now["pots"]) > 1


@pytest.mark.covers("R11", "R13")
def test_a_call_and_a_message_leave_nothing_to_see_that_day():
    showing = rule.showing(play((0, "call elder")), DAY)
    assert showing == {"light": False, "dew": False, "wet": False}
    busy = play((0, "snap:a instant:a task"))
    assert rule.showing(busy, DAY) == {"light": True, "dew": True, "wet": True}
    assert not any(rule.showing(busy, DAY + timedelta(days=1)).values())


# --- in the app ----------------------------------------------------------------------


@pytest.mark.covers("R11")
def test_a_day_through_the_real_plant(make_user, make_group, fake_clock):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, "College", "friends", members=[appa])
    new = state(amma, group)
    assert new["stage"] == 0 and new["seen"] is None and points(amma, group) == 0
    add(group, amma)
    add(group, amma)
    assert points(amma, group) == 23
    add(group, appa)
    assert points(amma, group) == 30
    add(group, None, "task")
    add(group, None, "call")
    assert points(amma, group) == 55
    now = state(amma, group)
    assert now["today"] == {"light": True, "dew": False, "wet": True}
    assert now["seed"] == state(appa, group)["seed"]
    fake_clock.advance(days=1)
    assert state(amma, group)["today"] == {"light": False, "dew": False, "wet": False}
    add(group, None, "call")
    assert points(amma, group) == 85 and state(amma, group)["stage"] == 1


@pytest.mark.covers("R11")
def test_seen_is_when_this_viewer_last_looked(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, "College", "friends", members=[appa])
    assert state(amma, group)["seen"] is None
    add(group, amma)
    first = state(amma, group)
    assert first["seen"][0]["g"] == 0 and first["pots"][0]["g"] == 23
    assert state(amma, group)["seen"] == first["pots"]
    assert state(appa, group)["seen"] is None


@pytest.mark.covers("R11")
def test_it_never_shrinks_when_an_account_is_deleted(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, "College", "friends", members=[appa])
    add(group, appa)
    add(group, amma)
    before = points(amma, group)
    run("DELETE FROM app_user WHERE id = ?", appa.id)
    assert points(amma, group) == before
    assert appa.id not in json.dumps(rows("SELECT * FROM plant"))
    add(group, amma)
    assert points(amma, group) == before


@pytest.mark.covers("R11")
def test_a_day_is_the_groups_own_day(make_user, make_group, fake_clock):
    amma, neil = make_user("Amma"), make_user("Neil", tz="America/New_York")
    india, york = make_group(amma, "India", "friends"), make_group(neil, "York", "friends")
    fake_clock.set(local("2026-12-23 23:50"))
    add(india, amma)
    add(york, neil)
    fake_clock.advance(minutes=20)  # past midnight in India, afternoon in New York
    add(india, amma)
    add(york, neil)
    assert points(amma, india) == 46 and points(neil, york) == 23


@pytest.mark.covers("R11", "R30")
def test_a_sandbox_plant_uses_sandbox_days(make_user, make_group, make_world):
    world = make_world(offset_s=2 * 86400)
    amma = make_user("Amma", world=world)
    group = make_group(amma)
    add(group, amma)
    assert rows("SELECT local_date FROM plant_share") == [{"local_date": "2026-12-25"}]


@pytest.mark.covers("R11")
def test_reaching_a_stage_is_an_event_and_a_push(make_user, make_group):
    amma, appa, other = make_user("Amma"), make_user("Appa"), make_user("Other")
    group = make_group(amma, "College", "friends", members=[appa])
    make_group(other, "Elsewhere")
    grown(group, 60)
    add(group, amma)  # 83 points
    assert rows("SELECT * FROM event WHERE kind = 'stage'") == [] and pushes("stage") == []
    add(group, appa)  # 90: Young plant
    assert state(amma, group)["stage"] == 2
    (event,) = rows("SELECT * FROM event WHERE kind = 'stage'")
    assert event["group_id"] == group["id"] and event["actor_id"] is None
    queued = pushes("stage")
    assert appa.id in {p["user_id"] for p in queued} <= {amma.id, appa.id}
    assert {p["group_id"] for p in queued} == {group["id"]}
    add(group, None, "call")
    assert len(rows("SELECT * FROM event WHERE kind = 'stage'")) == 1  # said once
    assert len(pushes("stage")) == len(queued)
    listed = amma.client.get("/api/groups").json()
    assert listed[0]["stage"] == 2


@pytest.mark.covers("R6", "R11")
def test_only_an_instant_grows_it_without_a_hint(make_user, make_group):
    """The only hint for an instant is `pile` (CONTRACTS 4)."""
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, "College", "friends", members=[appa])
    with listening(appa) as heard:
        add(group, amma, "instant")
        assert heard.types() == set()
    assert points(appa, group) == 20 and state(appa, group)["today"]["dew"] is True
    with listening(appa) as heard:
        add(group, amma, "snap")
        assert heard.types() == {"plant"}


@pytest.mark.covers("R11")
def test_no_names_and_no_counts_per_person(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    stranger = make_user("Stranger")
    group = make_group(amma, "College", "friends", members=[appa])
    add(group, amma)
    seen = state(appa, group)
    assert set(seen) == {"seed", "stage", "pots", "today", "seen", "trouble"}
    assert set(seen["today"]) == {"light", "dew", "wet"}
    assert set(seen["pots"][0]) == {"g", "stem", "leaf", "branch", "wood"}
    assert stranger.client.get(f"/api/groups/{group['id']}/plant").status_code == 404


@pytest.mark.covers("R11")
def test_who_shared_is_forgotten_after_the_day(make_user, make_group, fake_clock, tick):
    amma = make_user("Amma")
    group = make_group(amma, "College", "friends")
    add(group, amma)
    done = amma.client.post(f"/api/groups/{group['id']}/tasks/0/done")
    assert done.status_code == 200
    assert len(rows("SELECT * FROM plant_share")) == 1 and rows("SELECT * FROM task_done")
    fake_clock.set(local("2026-12-24 03:01"))
    tick()
    assert rows("SELECT * FROM plant_share") == [] and rows("SELECT * FROM task_done") == []
    assert points(amma, group) == 33


@pytest.mark.covers("R11")
@pytest.mark.parametrize(
    ("drops", "stage"), [(1, 1), (5, 1), (6, 2), (14, 2), (15, 3), (29, 3), (30, 4), (90, 4)]
)
def test_an_older_database_keeps_every_plants_stage(drops, stage):
    old = sqlite3.connect(":memory:", isolation_level=None)
    old.executescript(
        "CREATE TABLE grp(id TEXT PRIMARY KEY);"
        "CREATE TABLE event(group_id TEXT, kind TEXT);"
        "CREATE TABLE plant_share(group_id TEXT, local_date TEXT, user_id TEXT);"
        "CREATE TABLE plant_seen(group_id TEXT, user_id TEXT, drops INT);"
        "CREATE TABLE plant_day(group_id TEXT, local_date TEXT, drops INT);"
        "INSERT INTO grp VALUES ('g');"
        "INSERT INTO event VALUES ('g', 'task'), ('g', 'photo'), ('g', 'call');"
        "INSERT INTO plant_share VALUES ('g', '2026-12-01', 'u');"
    )
    old.execute("INSERT INTO plant_day VALUES ('g', '2026-12-01', ?)", (drops,))
    migrate.run(old)
    migrate.run(old)  # a second start changes nothing
    ((saved,),) = old.execute("SELECT state_json FROM plant").fetchall()
    moved = json.loads(saved)
    assert rule.stage(moved) == stage and moved["last"] == "2026-12-01"
    pot = moved["pots"][0]
    assert pot["stem"] + pot["leaf"] + pot["branch"] + pot["wood"] <= pot["g"]
    assert old.execute("SELECT * FROM plant_share").fetchall() == []
    left = {r[0] for r in old.execute("SELECT name FROM sqlite_master")}
    assert "plant_day" not in left and "plant_seen" not in left


# --- a family's tulsi: 30 good days ----------------------------------------------------


def month_of(days, quiet=(), start=None, seed=0):
    """A task every day of `days`; on the `quiet` ones somebody else did nothing."""
    now = month.judge(start or rule.new_state(), DAY, lambda _: True, seed)
    for n in range(days):
        day = DAY + timedelta(days=n)
        now = month.judge(now, day, lambda d: (d - DAY).days not in quiet, seed)
        now = month.apply(now, day, "task")
    return month.judge(now, DAY + timedelta(days=days), lambda d: (d - DAY).days not in quiet, seed)


@pytest.mark.covers("R11")
def test_a_tulsi_is_full_after_thirty_good_days_and_grows_on_each():
    heights = [total(month_of(n)) for n in range(32)]
    assert heights[0] == 0 and heights[29] < rule.FULL == heights[30]
    assert all(later > earlier for earlier, later in zip(heights, heights[1:], strict=False))
    assert [rule.stage(month_of(n)) for n in (0, 1, 3, 4, 10, 19, 30)] == [0, 1, 1, 2, 3, 4, 4]
    assert [pot["g"] for pot in month_of(31)["pots"]] == [rule.FULL, month.GROWTH]


@pytest.mark.covers("R11")
def test_one_quiet_person_takes_the_day_back_and_half_a_day_more():
    good, bad = month_of(10), month_of(10, quiet={9})
    before = total(month_of(9))
    assert total(good) == before + month.GROWTH and good["trouble"] is None
    assert total(bad) == before - month.SETBACK
    assert bad["trouble"]["cause"] in month.CAUSES
    pot = bad["pots"][0]
    assert pot["stem"] + pot["leaf"] + pot["branch"] + pot["wood"] <= pot["g"]
    # The next activity, by anyone, clears the cause and grows it again.
    after = month.apply(bad, DAY + timedelta(days=10), "snap")
    assert after["trouble"] is None and total(after) == total(bad) + month.GROWTH


@pytest.mark.covers("R11")
def test_a_stage_can_be_lost_but_the_plant_never_dies():
    young = month_of(4)
    assert rule.stage(young) == 2
    assert rule.stage(month_of(5, quiet={4})) == 2 and rule.stage(month_of(5, quiet={3, 4})) == 1
    gone = month.judge(month_of(30), DAY + timedelta(days=4000), lambda _: False, 0)
    assert total(gone) == 1 and rule.stage(gone) == 1
    seed = month.judge(rule.new_state(), DAY, lambda _: True, 0)
    waits = month.judge(seed, DAY + timedelta(days=9), lambda _: False, 0)
    assert total(waits) == 0 and waits["trouble"] is None


@pytest.mark.covers("R11")
def test_each_quiet_day_has_one_cause_and_five_days_have_five():
    for seed in range(7):
        causes = [month.cause(seed, DAY + timedelta(days=n)) for n in range(12)]
        assert all(set(causes[n : n + 5]) == set(month.CAUSES) for n in range(8))
    now, seen = month_of(20), []
    for n in range(21, 26):
        now = month.judge(now, DAY + timedelta(days=n), lambda _: False, 0)
        seen.append(now["trouble"]["cause"])
        assert total(now) == 20 * month.GROWTH - (n - 20) * month.SETBACK
    assert set(seen) == set(month.CAUSES)


@pytest.mark.covers("R11")
def test_a_seedling_beside_a_full_plant_goes_if_its_first_day_was_quiet():
    lost = month_of(31, quiet={30})
    assert [pot["g"] for pot in lost["pots"]] == [rule.FULL - month.SETBACK]


@pytest.mark.covers("R11")
def test_a_family_day_needs_everyone(make_user, make_group, fake_clock):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    add(group, amma, "task")  # they all joined today, so nobody is waited for yet
    fake_clock.advance(days=1)
    assert (points(amma, group), state(amma, group)["trouble"]) == (27, None)
    add(group, amma, "task")
    assert points(amma, group) == 54
    add(group, appa, "snap")
    assert points(amma, group) == 54  # one day's growth, however many take part
    fake_clock.advance(days=1)
    assert (points(amma, group), state(amma, group)["trouble"]) == (54, None)
    add(group, amma, "task")
    fake_clock.advance(days=1)  # Appa was quiet
    assert points(amma, group) == 41 and state(appa, group)["trouble"] in month.CAUSES
    seen = amma.client.get(f"/api/groups/{group['id']}/plant").text
    assert "Appa" not in seen and appa.id not in seen
    fake_clock.advance(days=1)  # and then both
    assert points(amma, group) == 28
    add(group, appa, "instant")
    now = state(amma, group)
    assert now["trouble"] is None and now["pots"][0]["g"] == 55


@pytest.mark.covers("R11", "R13")
def test_a_group_call_is_a_good_day_for_all(make_user, make_group, fake_clock):
    """Who was on it is never kept, so nobody can be called quiet that day."""
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    fake_clock.advance(days=1)
    add(group, None, "call")
    fake_clock.advance(days=1)
    assert points(amma, group) == 27 and state(amma, group)["trouble"] is None


@pytest.mark.covers("R11")
def test_people_who_left_are_not_waited_for(make_user, make_group, fake_clock):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    fake_clock.advance(days=1)
    add(group, amma, "task")
    assert appa.client.post(f"/api/groups/{group['id']}/leave").status_code == 204
    fake_clock.advance(days=1)
    assert points(amma, group) == 27


@pytest.mark.covers("R11")
def test_the_night_judges_the_day_before_it_forgets_who(make_user, make_group, fake_clock, tick):
    amma, appa = make_user("Amma"), make_user("Appa")
    good, bad = make_group(amma, members=[appa]), make_group(amma, "Other", members=[appa])
    fake_clock.advance(days=1)
    for group in (good, bad):
        grown(group, 100)
        state(amma, group)
    for user, group in ((amma, good), (appa, good), (amma, bad)):
        add(group, user, "task")
    fake_clock.set(local("2026-12-25 03:01"))
    tick()
    assert rows("SELECT * FROM plant_share") == []
    assert points(amma, good) == 127 and points(amma, bad) == 87  # and no longer a young plant
    assert [e["group_id"] for e in rows("SELECT * FROM event WHERE kind = 'stage_down'")] == [
        bad["id"]
    ]
    everything = json.dumps(rows("SELECT * FROM plant"))
    assert amma.id not in everything and appa.id not in everything


@pytest.mark.covers("R11")
def test_a_plant_from_before_this_rule_is_not_punished(make_user, make_group, fake_clock):
    amma = make_user("Amma")
    group = make_group(amma)
    old = rule.apply(rule.new_state(), date(2026, 12, 1), "snap", amma.id)
    old["pots"][0]["g"] = 300
    with db.write() as conn:
        plant.save(conn, group["id"], old)
    run("DELETE FROM plant_share")
    assert points(amma, group) == 300 and state(amma, group)["trouble"] is None
