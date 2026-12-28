"""The family graph: only what this listener may know, and only what was recorded."""

import pytest
from family_help import a_family, for_ajji, for_member, share, tell
from helpers import run
from koodu import db
from koodu.errors import ApiError
from koodu.features.elder import family_graph
from koodu.features.elder.family_graph import Kind, Rel


@pytest.fixture
def home(make_user, make_group, fake_clock):
    return a_family(make_user, make_group, fake_clock)


def ids(facts) -> list[str]:
    return [fact.item.id for fact in facts]


def test_a_member_finds_what_their_own_group_shared(home):
    graph = for_member(home.meera, home.group)
    assert ids(graph.get_person_activity(home.ananya.id)) == [
        home.garden,
        home.exams,
        home.birthday,
    ]
    assert ids(graph.get_photos()) == [home.garden, home.cricket, home.birthday]
    assert ids(graph.get_related_stories(home.ananya.id)) == [home.exams]
    assert ids(graph.search_family_context("what about the birthdays")) == [home.birthday]


def test_another_group_stays_out_of_reach(home, make_user, make_group):
    stranger = make_user("Stranger")
    theirs = make_group(stranger, "Theirs", members=[home.ananya])
    secret = share(home.ananya, theirs, caption="Birthday in the other family")
    with db.read() as conn:
        for asks, group in ((stranger, home.group), (home.meera, theirs)):
            with pytest.raises(ApiError) as refused:
                family_graph.for_member(conn, asks.id, group["id"])
            assert refused.value.status == 404
        with pytest.raises(ApiError):
            family_graph.for_grandparent(conn, home.group["id"], stranger.id)
    # Ananya is in both, and still neither graph holds the other's photo.
    for graph in (for_member(home.ananya, home.group), for_ajji(home.group)):
        assert secret not in graph.nodes and stranger.id not in graph.nodes
        assert ids(graph.search_family_context("birthday")) == [home.birthday]


def test_a_memory_reaches_only_those_it_was_told_to(home):
    chosen = tell(home.ananya, home.group, "A surprise plan", "selected", [home.arjun.id])
    private = tell(home.ananya, home.group, "Only my own diary", "private")
    arjun, meera = for_member(home.arjun, home.group), for_member(home.meera, home.group)
    assert ids(arjun.get_related_memories(home.arjun.id)) == [chosen]
    for graph in (meera, for_ajji(home.group)):
        assert chosen not in graph.nodes and graph.search_family_context("surprise plan") == []
    for graph in (arjun, meera, for_ajji(home.group)):
        assert private not in graph.nodes
    assert private in for_member(home.ananya, home.group).nodes


def test_who_else_was_chosen_is_told_only_to_the_author(home):
    chosen = tell(
        home.ananya, home.group, "For you two", "selected", [home.arjun.id, home.meera.id]
    )
    to = {e.dst for e in for_member(home.arjun, home.group).out(chosen, Rel.ADDRESSED_TO)}
    assert to == {home.arjun.id}
    to = {e.dst for e in for_member(home.ananya, home.group).out(chosen, Rel.ADDRESSED_TO)}
    assert to == {home.arjun.id, home.meera.id}


@pytest.mark.parametrize("blocker, blocked", [("meera", "ananya"), ("ananya", "meera")])
def test_someone_blocked_either_way_is_not_there(home, blocker, blocked):
    by, of = getattr(home, blocker), getattr(home, blocked)
    assert by.client.post("/api/blocks", json={"user_id": of.id}).status_code < 300
    for graph in (for_member(home.meera, home.group), for_ajji(home.group, home.meera)):
        assert home.ananya.id not in graph.nodes and home.birthday not in graph.nodes
        assert graph.get_person("Ananya") is None
        assert ids(graph.get_photos()) == [home.cricket]
    # Nobody else notices.
    assert home.birthday in for_ajji(home.group, home.arjun).nodes


def test_what_is_deleted_cannot_be_found(home):
    assert home.ananya.client.delete(f"/api/moments/{home.birthday}").status_code < 300
    assert home.ananya.client.delete(f"/api/memories/{home.exams}").status_code < 300
    for graph in (for_member(home.meera, home.group), for_ajji(home.group)):
        assert home.birthday not in graph.nodes and home.exams not in graph.nodes
        assert graph.search_family_context("birthday college exams") == []


def test_an_account_or_a_group_that_goes_takes_everything(home):
    gone = home.ananya.client.request("DELETE", "/api/me", json={"pin": "482913"})
    assert gone.status_code < 300, gone.text
    graph = for_ajji(home.group)
    assert home.ananya.id not in graph.nodes and ids(graph.get_photos()) == [home.cricket]
    run("DELETE FROM grp WHERE id = ?", home.group["id"])
    with pytest.raises(ApiError):
        for_ajji(home.group)


def test_someone_who_left_is_not_told_of(home):
    run("UPDATE member SET left_at = '2026-12-24' WHERE user_id = ?", home.arjun.id)
    graph = for_ajji(home.group)
    assert home.arjun.id not in graph.nodes and home.cricket not in graph.nodes


def test_two_hops_give_the_right_person_words_and_time(home, fake_clock):
    graph = for_ajji(home.group)
    [found] = graph.search_family_context("birthday")
    assert found.by.name == "Ananya" and found.item.text == "Birthday cake with four candles"
    assert graph.days_ago(found.item) == 1
    assert [(e.src, e.rel, e.dst) for e in found.via] == [
        (home.ananya.id, Rel.SHARED, home.birthday),
        (home.birthday, Rel.BELONGS_TO, home.group["id"]),
    ]
    # From the photo to whoever shared it, and on to what else they shared.
    reached = graph.traverse(home.birthday, 2, (Rel.SHARED, Rel.AUTHORED))
    assert set(reached) == {home.ananya.id, home.garden, home.exams}
    assert len(reached[home.exams]) == 2
    assert all(len(path) <= 3 for path in graph.traverse(home.birthday, 99).values())


def test_only_what_was_recorded_is_an_edge(home):
    graph = for_member(home.meera, home.group)
    rels = {edge.rel for id in graph.nodes for edge in graph.out(id)}
    assert rels <= set(Rel) and not any("kin" in rel or "parent" in rel for rel in Rel)
    people = {p.id for p in graph.people()}
    # Two people are joined by nothing but the group.
    assert not [e for id in people for e in graph.out(id) if e.dst in people]
    assert graph.get_related_memories(home.meera.id) == []
    assert graph.get_person("Grandmother") is None and graph.get_photo_context("made-up") is None
    assert graph.out(home.birthday, Rel.RELATED_TO) == []


def test_answers_to_the_same_question_are_related(home):
    asked = "What did your first school smell of?"
    first = tell(home.ananya, home.group, "Chalk and rain.", question=asked)
    second = tell(home.arjun, home.group, "Wet umbrellas.", question=asked)
    graph = for_ajji(home.group)
    assert ids(graph.get_related_stories(home.ananya.id))[-1] == second
    assert {first, second} <= set(ids(graph.get_event_context("chalk")))


def test_a_peek_is_told_only_while_it_lasts(home, seed, fake_clock):
    from helpers import iso_in

    for id, no_reuse, until in (("p1", 0, 3600), ("p2", 1, 3600), ("p3", 0, -5)):
        seed(
            "photo",
            id=id,
            owner_id=home.arjun.id,
            kind="snap",
            caption=f"Peek {id}",
            file="",
            no_reuse=no_reuse,
            release_at=iso_in(-60),
            expires_at=iso_in(until),
            created_at=iso_in(-60),
        )
        seed("photo_group", photo_id=id, group_id=home.group["id"])
    seen = {n.id for n in for_ajji(home.group).of(Kind.PHOTO)}
    assert seen == {"p1"}
    # Meera has not opened it, so even its words stay a surprise.
    assert "p1" not in for_member(home.meera, home.group).nodes
    fake_clock.advance(hours=2)
    assert for_ajji(home.group).of(Kind.PHOTO) == []


def test_no_number_and_no_account_detail_is_in_it(home):
    for graph in (for_ajji(home.group), for_member(home.ananya, home.group)):
        everything = repr(graph.nodes)
        assert "55500" not in everything and home.ananya.handle not in everything


@pytest.mark.parametrize(
    ("name", "said", "same"),
    [
        ("Ananya", "அனன்யா", True),
        ("Ananya", "अनन्या", True),
        ("Arjun", "அர்ஜுனுக்கு", True),
        ("Karthik", "கார்த்திக்", True),
        ("Arjun", "Arjun's", True),
        ("Ananya", "நாய்", False),
        ("Ravi", "ரவை", False),
        ("Arjun", "Arjuna", False),
    ],
)
def test_a_name_in_another_script(name, said, same):
    assert family_graph.same_name(name, said) is same
