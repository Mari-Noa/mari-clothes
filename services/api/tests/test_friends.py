from tests.test_closet import add_item
from tests.test_users import auth, signup


def people(client, headers):
    lists = client.get("/friends", headers=headers).json()
    return {k: [p["name"] for p in v] for k, v in lists.items()}


def test_friends_see_each_others_closet_only_after_yes(client):
    noa = auth(signup(client).json())
    dana_id = client.get("/me", headers=(dana := auth(signup(client, email="dana@example.com",
                                                                     name="Dana").json()))).json()["id"]  # fmt: skip
    add_item(client, dana, name="Red dress", section_id=3)

    assert client.post("/friends", headers=noa, json={"email": "nobody@example.com"}).status_code == 404
    assert client.post("/friends", headers=noa, json={"email": "Dana@Example.com"}).status_code == 201
    assert people(client, noa)["outgoing"] == ["Dana"]
    assert client.get(f"/friends/{dana_id}/closet", headers=noa).status_code == 404  # no yes yet

    request = client.get("/friends", headers=dana).json()["incoming"][0]
    assert client.post(f"/friends/{request['id']}/accept", headers=noa).status_code == 404  # only Dana can
    client.post(f"/friends/{request['id']}/accept", headers=dana)
    assert people(client, noa)["friends"] == ["Dana"] and people(client, dana)["friends"] == ["Noa"]

    closet = client.get(f"/friends/{dana_id}/closet", headers=noa).json()
    assert closet["name"] == "Dana" and [i["name"] for i in closet["items"]] == ["Red dress"]
    assert [s["name"] for s in closet["sections"]] == ["Dresses"]

    client.delete(f"/friends/{request['id']}", headers=noa)  # unfriend
    assert client.get(f"/friends/{dana_id}/closet", headers=noa).status_code == 404


def test_asking_back_accepts(client):
    noa = auth(signup(client).json())
    dana = auth(signup(client, email="dana@example.com", name="Dana").json())
    client.post("/friends", headers=noa, json={"email": "dana@example.com"})
    client.post("/friends", headers=dana, json={"email": "noa@example.com"})
    assert people(client, noa)["friends"] == ["Dana"]
    assert client.post("/friends", headers=noa, json={"email": "noa@example.com"}).status_code == 422
