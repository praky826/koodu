"""How fresh the plant looks is apart from how much it has grown."""

from datetime import date, timedelta

from koodu import db, tulsi, vitality

DAY = date(2026, 9, 1)


def state(group):
    with db.read() as conn:
        return tulsi.state(conn, group["id"])


def add(group, who, kind="moment"):
    with db.write() as conn:
        tulsi.add(conn, group["id"], who.id, kind)


def test_it_dries_slowly_and_never_further_than_the_last_step():
    seen = [
        vitality.level(vitality.tiredness({DAY: 10}, DAY + timedelta(days=n))) for n in range(400)
    ]
    assert seen[:4] == ["active"] * 4  # one missed day, or two, changes nothing
    assert seen[4] == "quiet" and seen[8] == "sleeping" and seen[15] == "long"
    assert set(seen[15:]) == {"long"}


def test_one_small_act_does_not_undo_a_long_quiet_but_a_few_good_days_do():
    today = DAY + timedelta(days=30)
    days = {DAY: 10, today: 2}
    assert vitality.level(vitality.tiredness(days, today)) == "long"
    levels = []
    for n in range(4):
        days[today + timedelta(days=n)] = 9
        tired = vitality.tiredness(days, today + timedelta(days=n))
        levels.append(vitality.level(tired))
    assert levels[-1] == "active" and len(set(levels)) > 1


def test_growth_stays_while_the_leaves_dry_and_nobody_is_named(make_user, make_group, fake_clock):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    for kind in ("moment", "memory", "quest"):
        add(group, amma, kind)
        add(group, appa, kind)
    before = state(group)
    assert before["vitality"] == "active" and before["recovering"] is False
    fake_clock.advance(days=40)
    after = state(group)
    assert after["vitality"] == "long"
    assert (after["stage"], after["pots"], after["progress"]) == (
        before["stage"],
        before["pots"],
        before["progress"],
    )
    add(group, amma)
    back = state(group)
    assert back["vitality"] != "active" and back["recovering"] is True
    assert amma.id not in str(back) and "Amma" not in str(back)
