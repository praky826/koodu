"""The creator's role passes on when they go (R27)."""

import pytest
from conftest import PIN


@pytest.fixture
def family(make_user, make_group):
    class Family:
        amma, appa = make_user("Amma"), make_user("Appa")
        meena = make_user("Meenakshi")
        group = make_group(amma, members=[appa, meena])

    return Family


def is_creator(user, group) -> bool:
    return user.client.get(f"/api/groups/{group['id']}").json()["is_creator"]


def leave(user, group):
    assert user.client.post(f"/api/groups/{group['id']}/leave").status_code == 204


@pytest.mark.covers("R27")
def test_the_longest_standing_member_takes_over_when_the_creator_leaves(family):
    path = f"/api/groups/{family.group['id']}"
    link = family.amma.client.post(f"{path}/invites").json()["url"]
    leave(family.amma, family.group)
    assert is_creator(family.appa, family.group)
    assert not is_creator(family.meena, family.group)
    assert family.meena.client.delete(f"{path}/invites").status_code == 403
    assert family.appa.client.delete(f"{path}/invites").status_code == 204
    body = {"user_id": family.meena.id}
    assert family.appa.client.post(f"{path}/remove", json=body).status_code == 204
    # The old creator's link stopped with them, and coming back does not take the role back.
    accept = f"/api/invites/{link.rsplit('/', 1)[1]}/accept"
    assert family.amma.client.post(accept).status_code == 404
    link = family.appa.client.post(f"{path}/invites").json()["url"]
    accept = f"/api/invites/{link.rsplit('/', 1)[1]}/accept"
    assert family.amma.client.post(accept).status_code == 200
    assert not is_creator(family.amma, family.group)
    assert is_creator(family.appa, family.group)


@pytest.mark.covers("R27")
def test_the_role_passes_when_the_creator_deletes_their_account(family):
    gone = family.amma.client.request("DELETE", "/api/me", json={"pin": PIN})
    assert gone.status_code == 204
    assert is_creator(family.appa, family.group)
    assert not is_creator(family.meena, family.group)


@pytest.mark.covers("R27")
def test_someone_else_leaving_changes_nothing(family):
    leave(family.appa, family.group)
    assert is_creator(family.amma, family.group)
    assert not is_creator(family.meena, family.group)
