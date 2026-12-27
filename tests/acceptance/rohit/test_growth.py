"""The collective growth rule: people first, then variety, then doing things together."""

from koodu import db, growth, tulsi


def grown(group):
    with db.read() as conn:
        return sum(p["g"] for p in tulsi.state(conn, group["id"])["pots"])


def add(group, who, kind, **extra):
    with db.write() as conn:
        return tulsi.add(conn, group["id"], who and who.id, kind, **extra)


def test_score_table():
    assert growth.score(2, 2, 3, True) == 10
    assert growth.score(1, 8, 1, False) < growth.score(2, 8, 1, False)
    assert growth.score(1, 8, 3, False) < growth.score(4, 8, 1, False)
    assert [growth.target(n) for n in (1, 2, 4, 6, 12, 20)] == [1, 2, 2, 3, 6, 6]


def test_repeats_add_nothing_and_people_add_most(make_user, make_group, fake_clock):
    people = [make_user(n) for n in ("Amma", "Appa", "Rahul", "Divya", "Sneha", "Kiran")]
    group = make_group(people[0], members=people[1:])
    add(group, people[0], "moment")
    one = grown(group)
    for _ in range(20):
        add(group, people[0], "moment")
    assert grown(group) == one
    add(group, people[1], "moment")
    assert grown(group) - one > one * 0.7


def test_never_shrinks_when_quiet(make_user, make_group, fake_clock):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    add(group, amma, "memory")
    before = grown(group)
    with db.read() as conn:
        stage = tulsi.state(conn, group["id"])["stage"]
    fake_clock.advance(days=60)
    with db.read() as conn:
        after = tulsi.state(conn, group["id"])
    assert grown(group) == before and after["stage"] == stage and after["water"] == 100


def test_flowers_when_most_of_the_group_came(make_user, make_group, fake_clock):
    people = [make_user(n) for n in ("Amma", "Appa", "Rahul")]
    group = make_group(people[0], members=people[1:])
    fake_clock.advance(days=4)  # Sunday, the first day of a week
    seen = []
    for person in people:
        seen.append(add(group, person, "moment")["bloomed"])
        fake_clock.advance(days=1)
    assert seen == [False, False, True]
    before = grown(group)
    fake_clock.advance(days=14)
    with db.read() as conn:
        assert tulsi.state(conn, group["id"])["blooming"] is False
    assert grown(group) == before


def test_files_nothing_points_at_are_swept(make_user, make_group, settings):
    from koodu import media
    from koodu.core import jobs

    amma = make_user("Amma")
    file = media.keep(b"x", "webp")
    with db.write() as conn:
        media.own(conn, file, amma.id, "image/webp")
        jobs.sweep_kept(conn)
    assert not (settings.data / file).exists()
