"""Writing to the courtyard: everyone in it reads it, and nobody else."""

import pytest
from conftest import PIN
from helpers import rows


@pytest.fixture
def pair(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    return amma, appa, make_group(amma, "Home", members=[appa])


def write(user, group, text):
    return user.client.post(f"/api/groups/{group['id']}/messages", json={"text": text})


def messages(user, group):
    page = user.client.get(f"/api/groups/{group['id']}/journal?kind=chat").json()
    return [i for i in page["items"] if i["kind"] == "message"]


def test_everyone_in_the_courtyard_reads_it(pair):
    amma, appa, group = pair
    assert write(amma, group, "  Dinner at eight  ").status_code == 201
    assert write(appa, group, "Coming").status_code == 201
    assert [(m["message"]["text"], m["mine"]) for m in messages(appa, group)] == [
        ("Coming", True),
        ("Dinner at eight", False),
    ]
    assert messages(amma, group)[0]["by"]["name"] == "Appa"
    words = amma.client.get(f"/api/words/message/{messages(amma, group)[0]['message']['id']}")
    assert words.status_code == 200


def unread(user, group, since=""):
    path = f"/api/groups/{group['id']}/messages/new"
    return user.client.get(path, params={"since": since})


def test_the_journal_leaves_messages_out_and_counts_them_for_each_reader(pair, make_user):
    amma, appa, group = pair
    write(amma, group, "One")
    write(amma, group, "Two")
    page = appa.client.get(f"/api/groups/{group['id']}/journal").json()
    assert "message" not in {i["kind"] for i in page["items"]}
    assert unread(appa, group).json() == {"n": 2}
    assert unread(amma, group).json() == {"n": 0}  # never your own
    assert unread(appa, group, messages(appa, group)[0]["at"]).json() == {"n": 0}
    assert unread(make_user("Other"), group).status_code == 404


def test_nobody_outside_it_reads_or_writes(pair, make_user):
    amma, _, group = pair
    write(amma, group, "Only us")
    other = make_user("Other")
    assert write(other, group, "Hello").status_code == 404
    assert other.client.get(f"/api/groups/{group['id']}/journal").status_code == 404
    one = messages(amma, group)[0]["message"]["id"]
    assert other.client.get(f"/api/words/message/{one}").status_code == 404


def test_only_its_writer_deletes_it(pair):
    amma, appa, group = pair
    one = write(amma, group, "Oops").json()["id"]
    assert appa.client.delete(f"/api/groups/{group['id']}/messages/{one}").status_code == 404
    assert amma.client.delete(f"/api/groups/{group['id']}/messages/{one}").status_code == 204
    assert messages(appa, group) == []


def test_blank_and_too_long_are_refused(pair):
    amma, _, group = pair
    assert write(amma, group, "   ").status_code == 400
    assert write(amma, group, "x" * 501).status_code >= 400
    assert messages(amma, group) == []


def test_deleting_an_account_takes_its_messages(pair):
    amma, appa, group = pair
    write(appa, group, "Coming at nine")
    gone = appa.client.request("DELETE", "/api/me", json={"pin": PIN})
    assert gone.status_code == 204
    assert messages(amma, group) == []
    assert rows("SELECT * FROM group_message") == []
