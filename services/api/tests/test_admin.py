import json

import pytest

from app import settings
from app.features.admin import cluster
from app.infra import weather
from tests.test_closet import add_item
from tests.test_users import auth, signup


@pytest.fixture
def admin(client, monkeypatch):
    monkeypatch.setattr(settings, "ADMIN_EMAILS", {"noa@example.com"})
    monkeypatch.setattr(weather, "_cache", {})
    monkeypatch.setattr(weather, "_fetch", lambda city: weather.Weather(city, 20, 12, 0, "sunny"))
    return auth(signup(client).json())  # signs up as noa@example.com


def test_only_admins_get_in(client, admin):
    dana = auth(signup(client, email="dana@example.com", name="Dana").json())
    assert client.get("/me", headers=dana).json()["is_admin"] is False
    assert client.get("/me", headers=admin).json()["is_admin"] is True
    for path in ["/admin/overview", "/admin/users", "/admin/problems", "/admin/users/1/closet"]:
        assert client.get(path, headers=dana).status_code == 403
        assert client.get(path).status_code == 401


def test_overview_users_and_closets(client, admin):
    dana = auth(signup(client, email="dana@example.com", name="Dana").json())
    add_item(client, dana, name="Red dress", section_id=3)
    overview = client.get("/admin/overview", headers=admin).json()
    assert overview["counts"]["users"] == 2 and overview["counts"]["items"] == 1
    checks = {c["name"]: c["ok"] for c in overview["checks"]}
    assert checks["Database"] and checks["Photo storage"] and checks["Weather"]
    assert not checks["Notifications"]  # no keys in tests
    assert overview["disks"] == []  # no metrics server in tests

    users = {u["name"]: u for u in client.get("/admin/users", headers=admin).json()}
    assert users["Dana"]["items"] == 1 and users["Noa"]["items"] == 0
    closet = client.get(f"/admin/users/{users['Dana']['id']}/closet", headers=admin).json()
    assert [i["name"] for i in closet["items"]] == ["Red dress"]


def test_disks_from_victoria_metrics(monkeypatch):
    answers = {
        "node_uname_info": [{"metric": {"instance": "10.0.0.1:9100", "nodename": "pi1"}, "value": [0, "1"]}],
        "node_filesystem_avail_bytes": [
            {"metric": {"instance": "10.0.0.1:9100", "mountpoint": "/mnt/usb"}, "value": [0, "60e9"]}
        ],
        "node_filesystem_size_bytes": [
            {"metric": {"instance": "10.0.0.1:9100", "mountpoint": "/mnt/usb"}, "value": [0, "80e9"]},
            {
                "metric": {"instance": "10.0.0.1:9100", "mountpoint": "/var/lib/kubelet/pods/x"},
                "value": [0, "1"],
            },
        ],
        "kube_node_status_condition": [{"metric": {"node": "pi1"}, "value": [0, "1"]}],
        "node_cpu": [{"metric": {"instance": "10.0.0.1:9100"}, "value": [0, "0.25"]}],
        "node_thermal": [{"metric": {"instance": "10.0.0.1:9100"}, "value": [0, "52.1"]}],
    }
    monkeypatch.setattr(settings, "METRICS_URL", "http://vm")
    monkeypatch.setattr(cluster, "query", lambda e: next((v for k, v in answers.items() if k in e), []))
    disks, pis = cluster.disks_and_pis()
    assert [(d.pi, d.mount, d.size_bytes, d.free_bytes) for d in disks] == [("pi1", "/mnt/usb", 80e9, 60e9)]
    assert (pis[0].name, pis[0].ready, pis[0].cpu, pis[0].temperature) == ("pi1", True, 0.25, 52.1)
    assert json.loads(pis[0].model_dump_json())["memory"] is None  # a missing number stays empty
