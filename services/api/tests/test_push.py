import base64
import os
from datetime import UTC, datetime
from types import SimpleNamespace

import pytest
import requests
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

from app import settings
from app.features.push import tasks
from app.features.push.keys import b64, make_keys
from app.infra import weather
from tests.test_closet import add_item
from tests.test_users import auth, signup


def device() -> dict:
    """A subscription like a real browser makes: its own key pair and a random secret."""
    key = ec.generate_private_key(ec.SECP256R1()).public_key()
    return {
        "endpoint": f"https://push.example.com/{b64(os.urandom(8))}",
        "keys": {
            "p256dh": b64(key.public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)),
            "auth": b64(os.urandom(16)),
        },
    }


@pytest.fixture
def pushes(monkeypatch):
    """Turns notifications on and catches what would go to the push service."""
    private, public = make_keys()
    monkeypatch.setattr(settings, "VAPID_PRIVATE_KEY", private)
    monkeypatch.setattr(settings, "VAPID_PUBLIC_KEY", public)
    sent, answer = [], SimpleNamespace(status=201)

    def post(url, data, headers, timeout):
        sent.append(SimpleNamespace(url=url, data=data, headers=headers))
        return SimpleNamespace(status_code=answer.status, text="", headers={}, reason="")

    monkeypatch.setattr(requests, "post", post)
    return sent, answer


def test_key_is_404_until_set_up(client):
    assert client.get("/push/key").status_code == 404


def test_subscribe_and_test_notification(client, pushes):
    sent, answer = pushes
    headers = auth(signup(client).json())
    assert len(base64.urlsafe_b64decode(client.get("/push/key").json()["public_key"] + "==")) == 65
    phone = device()
    assert client.post("/push/subscriptions", headers=headers, json=phone).status_code == 204
    client.post("/push/subscriptions", headers=headers, json=phone)  # subscribing twice keeps one

    assert client.post("/push/test", headers=headers).json() == {"sent": 1}
    assert sent[0].url == phone["endpoint"] and sent[0].headers["content-encoding"] == "aes128gcm"
    assert sent[0].headers["authorization"].startswith("vapid t=")  # signed with our key
    assert b"Notifications work" not in sent[0].data  # encrypted for that phone only

    answer.status = 410  # the phone unsubscribed in its settings
    assert client.post("/push/test", headers=headers).json() == {"sent": 0}
    answer.status = 201
    assert client.post("/push/test", headers=headers).json() == {"sent": 0}  # and we forgot it


def test_unsubscribe(client, pushes):
    headers = auth(signup(client).json())
    phone = device()
    client.post("/push/subscriptions", headers=headers, json=phone)
    client.delete("/push/subscriptions", headers=headers, params={"endpoint": phone["endpoint"]})
    assert client.post("/push/test", headers=headers).json() == {"sent": 0}


def test_morning_outfit(client, pushes, monkeypatch):
    sent, _ = pushes
    monkeypatch.setattr(weather, "_cache", {})
    monkeypatch.setattr(weather, "_fetch", lambda city: weather.Weather(city, 18, 11, 60, "rainy"))
    headers = auth(signup(client).json())
    client.patch("/me", headers=headers, json={"city": "Tel Aviv"})
    add_item(client, headers, name="Tee", section_id=1, colors=["white"], tags=[], seasons=[])
    add_item(client, headers, name="Jeans", section_id=2, colors=["blue"], tags=[], seasons=[])
    client.post("/push/subscriptions", headers=headers, json=device())
    signup(client, email="no-push@example.com")  # didn't turn notifications on: gets nothing

    tasks.morning_outfits(datetime(2026, 12, 21, 5, 0, tzinfo=UTC))  # 7:00 in Israel: not yet
    assert sent == []
    tasks.morning_outfits(datetime(2026, 12, 21, 5, 31, tzinfo=UTC))  # 7:31 in Israel: the default 07:30
    assert len(sent) == 1

    # Moved to London, wants it at 8:15: London's 8:15 is 10:15 in Israel.
    me = client.patch("/me", headers=headers, json={"time_zone": "Europe/London", "morning_at": "08:15"})
    assert me.json()["morning_at"] == "08:15" and me.json()["time_zone"] == "Europe/London"
    tasks.morning_outfits(datetime(2026, 12, 21, 5, 31, tzinfo=UTC))
    tasks.morning_outfits(datetime(2026, 12, 21, 8, 15, tzinfo=UTC))
    assert len(sent) == 2
    assert client.patch("/me", headers=headers, json={"morning_at": "08:10"}).status_code == 422
    assert client.patch("/me", headers=headers, json={"time_zone": "Mars/Base"}).status_code == 422
