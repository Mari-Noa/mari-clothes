NOA = {"email": "Noa@Example.com", "password": "correct horse", "name": "Noa", "invite_code": "dev"}


def signup(client, **changes):
    return client.post("/auth/signup", json=NOA | changes)


def auth(tokens):
    return {"Authorization": f"Bearer {tokens['access_token']}"}


def test_signup_then_see_my_profile(client):
    response = signup(client)
    assert response.status_code == 201
    me = client.get("/me", headers=auth(response.json())).json()
    assert me == {
        "id": 1,
        "email": "noa@example.com",
        "name": "Noa",
        "city": None,
        "theme": "blush",
        "photo_mode": "banner",
        "vibe_cards": True,
        "weekday_style": True,
        "morning_at": "07:30",
        "time_zone": "Asia/Jerusalem",
        "is_admin": False,
    }


def test_signup_needs_a_valid_invite_code(client):
    assert signup(client, invite_code="wrong").status_code == 403


def test_signup_rejects_short_passwords_and_duplicate_emails(client):
    assert signup(client, password="short").status_code == 422
    assert signup(client).status_code == 201
    assert signup(client, email="noa@example.com").status_code == 409


def test_login_with_right_and_wrong_password(client):
    signup(client)
    assert client.post(
        "/auth/login", json={"email": "noa@example.com", "password": "correct horse"}
    ).is_success
    wrong = client.post("/auth/login", json={"email": "noa@example.com", "password": "wrong horse"})
    unknown = client.post("/auth/login", json={"email": "nobody@example.com", "password": "correct horse"})
    assert wrong.status_code == unknown.status_code == 401


def test_me_needs_a_valid_token(client):
    assert client.get("/me").status_code == 401
    assert client.get("/me", headers={"Authorization": "Bearer nonsense"}).status_code == 401


def test_refresh_token_works_once(client):
    tokens = signup(client).json()
    new = client.post("/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert new.status_code == 200
    assert client.get("/me", headers=auth(new.json())).is_success
    again = client.post("/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert again.status_code == 401


def test_logout_kills_the_refresh_token(client):
    tokens = signup(client).json()
    assert client.post("/auth/logout", json={"refresh_token": tokens["refresh_token"]}).status_code == 204
    assert client.post("/auth/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code == 401


def test_update_profile_changes_only_what_was_sent(client):
    headers = auth(signup(client).json())
    me = client.patch("/me", headers=headers, json={"city": "Tel Aviv", "theme": "sage"}).json()
    assert (me["name"], me["city"], me["theme"]) == ("Noa", "Tel Aviv", "sage")
    assert client.patch("/me", headers=headers, json={"theme": "pink"}).status_code == 422


def test_photo_theme_can_fill_the_background(client):
    headers = auth(signup(client).json())
    assert client.get("/me", headers=headers).json()["photo_mode"] == "banner"
    me = client.patch("/me", headers=headers, json={"theme": "tokyo", "photo_mode": "background"}).json()
    assert (me["theme"], me["photo_mode"]) == ("tokyo", "background")
    assert (
        client.patch("/me", headers=headers, json={"photo_mode": None}).json()["photo_mode"] == "background"
    )
    assert client.patch("/me", headers=headers, json={"photo_mode": "tiled"}).status_code == 422


def test_users_only_see_themselves(client):
    noa = auth(signup(client).json())
    dana = auth(signup(client, email="dana@example.com", name="Dana").json())
    assert client.get("/me", headers=noa).json()["name"] == "Noa"
    assert client.get("/me", headers=dana).json()["name"] == "Dana"


def test_friends_invite_friends(client):
    noa = auth(signup(client).json())
    code = client.post("/invites", headers=noa).json()
    assert len(code["code"]) == 8 and code["used"] is False

    # The friend signs up with it (any case), once.
    dana = signup(client, email="dana@example.com", invite_code=code["code"].lower())
    assert dana.status_code == 201
    assert signup(client, email="eli@example.com", invite_code=code["code"]).status_code == 403
    assert client.get("/invites", headers=noa).json() == [{"code": code["code"], "used": True}]

    # At most 5 unused codes at a time.
    for _ in range(5):
        assert client.post("/invites", headers=noa).status_code == 201
    assert client.post("/invites", headers=noa).status_code == 409


def test_vibe_cards_can_be_turned_off(client):
    headers = auth(signup(client).json())
    assert client.get("/me", headers=headers).json()["vibe_cards"] is True
    assert client.patch("/me", headers=headers, json={"vibe_cards": False}).json()["vibe_cards"] is False
    assert client.patch("/me", headers=headers, json={"vibe_cards": None}).json()["vibe_cards"] is False
