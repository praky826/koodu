"""Around the Courtyard: newest first, whole items, and nothing that is not for everyone."""

from koodu import db, events
from koodu.ids import new_id


def journal(who, group, **ask):
    return who.client.get(f"/api/groups/{group['id']}/journal", params=ask).json()


def tell(who, group, words, visibility="group", **more):
    body = {"g": group["id"], "client_id": new_id(), "kind": "text", "text": words, **more}
    made = who.client.post("/api/memories", data=body | {"visibility": visibility})
    assert made.status_code < 300, made.text
    return made.json()["id"]


def event(group, kind, actor=None):
    with db.write() as conn:
        events.record(conn, group["id"], kind, actor and actor.id)


def test_order_filters_pages_and_replies(make_user, make_group, fake_clock):
    amma, appa, asha = make_user("Amma"), make_user("Appa"), make_user("Asha")
    group = make_group(amma, members=[appa, asha])
    first = tell(amma, group, "The blue scooter")
    fake_clock.advance(minutes=5)
    event(group, "stage")
    fake_clock.advance(minutes=5)
    second = tell(appa, group, "It stopped halfway")
    fake_clock.advance(minutes=5)
    tell(appa, group, "Only for me", "private")
    fake_clock.advance(minutes=5)
    tell(asha, group, "We both walked", reply_to=first)

    everything = journal(asha, group)
    refs = [i["id"] for i in everything["items"]]
    assert refs[0] == f"memory:{second}" and refs[-1] == f"memory:{first}"
    assert [i["at"] for i in everything["items"]] == sorted(
        (i["at"] for i in everything["items"]), reverse=True
    )
    # A reply stays with its story, and a private memory is not there even for its author.
    assert everything["items"][-1]["memory"]["replies"] == 1
    assert "Only for me" not in str(journal(appa, group))
    assert {i["kind"] for i in journal(asha, group, kind="memories")["items"]} == {"memory"}
    assert "memory" not in {i["kind"] for i in journal(asha, group, kind="activities")["items"]}

    page = journal(asha, group, n=1)
    seen = [page["items"][0]["id"]]
    while page["more"]:
        page = journal(asha, group, n=1, before=page["items"][-1]["at"])
        seen += [i["id"] for i in page["items"]]
    assert seen == refs

    stranger = make_user("Stranger")
    assert stranger.client.get(f"/api/groups/{group['id']}/journal").status_code == 404


def test_a_quest_names_only_who_asked_for_it(make_user, make_group):
    amma, appa, asha = make_user("Amma"), make_user("Appa"), make_user("Asha")
    group = make_group(amma, members=[appa, asha])
    path = f"/api/groups/{group['id']}/quest"
    assert appa.client.post(f"{path}-told").status_code == 409  # nothing done yet
    assert amma.client.post(f"{path}/done").status_code == 200
    line = next(i for i in journal(asha, group)["items"] if i["kind"] == "quest")
    assert line["by"] is None
    for _ in range(2):
        assert amma.client.post(f"{path}-told").status_code == 204
    lines = [i for i in journal(asha, group)["items"] if i["kind"].startswith("quest")]
    assert [(i["kind"], i["by"]["name"]) for i in lines] == [("quest_told", "Amma")]
