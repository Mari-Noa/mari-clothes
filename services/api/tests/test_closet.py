import json
from io import BytesIO

from PIL import Image
from pillow_heif import from_pillow

from tests.test_users import auth, signup


def photo(fmt="JPEG", size=(2400, 1800)) -> bytes:
    """A photo like a phone makes, with a GPS location hidden in its EXIF."""
    img = Image.new("RGB", size, "navy")
    out = BytesIO()
    if fmt == "HEIF":
        from_pillow(img).save(out, format="HEIF")
        return out.getvalue()
    exif = Image.Exif()
    exif[0x8825] = {1: "N", 2: (32.0, 4.0, 0.0)}  # GPS info: somewhere in Tel Aviv
    img.save(out, fmt, exif=exif)
    return out.getvalue()


def add_item(client, headers, photo_bytes=None, **fields):
    data = {
        "name": "Blue jeans",
        "section_id": 2,
        "colors": ["blue"],
        "seasons": ["autumn"],
        "tags": ["everyday"],
    }
    files = {"photo": ("jeans.jpg", photo_bytes, "image/jpeg")} if photo_bytes else None
    return client.post("/items", headers=headers, data={"data": json.dumps(data | fields)}, files=files)


def test_everyone_starts_with_the_built_in_sections(client):
    headers = auth(signup(client).json())
    names = [s["name"] for s in client.get("/sections", headers=headers).json()]
    assert names[:3] == ["Tops", "Bottoms", "Dresses"] and len(names) == 11


def test_add_item_with_photo_makes_jpegs_without_gps(client):
    headers = auth(signup(client).json())
    item = add_item(client, headers, photo()).json()
    assert item["photo_status"] == "processing"  # the job runs right away in tests, but after the answer

    item = client.get(f"/items/{item['id']}", headers=headers).json()
    assert item["photo_status"] == "ready"
    thumb = Image.open(BytesIO(client.get(item["thumb_url"]).content))
    full = Image.open(BytesIO(client.get(item["photo_url"]).content))
    assert (thumb.format, max(thumb.size), max(full.size)) == ("JPEG", 400, 1600)
    assert not full.getexif()  # no GPS, no camera details


def test_iphone_heic_photos_become_jpeg(client):
    headers = auth(signup(client).json())
    item = add_item(client, headers, photo("HEIF", (800, 600))).json()
    item = client.get(f"/items/{item['id']}", headers=headers).json()
    assert Image.open(BytesIO(client.get(item["photo_url"]).content)).format == "JPEG"


def test_photo_links_need_a_valid_signature(client):
    headers = auth(signup(client).json())
    item = add_item(client, headers, photo()).json()
    url = client.get(f"/items/{item['id']}", headers=headers).json()["thumb_url"]
    assert client.get(url.replace("sig=", "sig=0")).status_code == 404
    assert client.get(url.replace("/thumb", "/full")).status_code == 404


def test_not_a_photo_is_refused(client):
    headers = auth(signup(client).json())
    assert add_item(client, headers, b"hello").status_code == 422


def test_filters_and_search(client):
    headers = auth(signup(client).json())
    add_item(client, headers)
    add_item(
        client,
        headers,
        name="Red party dress",
        section_id=3,
        colors=["red"],
        seasons=["summer"],
        tags=["party"],
    )

    def names(**params):
        return [i["name"] for i in client.get("/items", headers=headers, params=params).json()]

    assert names() == ["Red party dress", "Blue jeans"]
    assert names(section_id=2) == ["Blue jeans"]
    assert (
        names(color="red")
        == names(tag="party")
        == names(season="summer")
        == names(q="dress")
        == ["Red party dress"]
    )
    assert client.get("/items", headers=headers, params={"color": "rainbow"}).status_code == 422


def test_nobody_sees_or_changes_another_closet(client):
    noa = auth(signup(client).json())
    dana = auth(signup(client, email="dana@example.com").json())
    item = add_item(client, noa).json()
    assert client.get("/items", headers=dana).json() == []
    assert client.get(f"/items/{item['id']}", headers=dana).status_code == 404
    assert client.patch(f"/items/{item['id']}", headers=dana, json={"name": "mine"}).status_code == 404
    assert client.delete(f"/items/{item['id']}", headers=dana).status_code == 404
    mine = client.post("/sections", headers=dana, json={"name": "Hats"}).json()
    assert add_item(client, noa, section_id=mine["id"]).status_code == 422


def test_edit_and_delete_item(client):
    headers = auth(signup(client).json())
    item = add_item(client, headers, photo(), brand="Levi's").json()
    edited = client.patch(
        f"/items/{item['id']}", headers=headers, json={"name": "Old jeans", "brand": None}
    ).json()
    assert (edited["name"], edited["brand"], edited["colors"]) == ("Old jeans", None, ["blue"])
    url = client.get(f"/items/{item['id']}", headers=headers).json()["thumb_url"]
    assert client.delete(f"/items/{item['id']}", headers=headers).status_code == 204
    assert client.get(url).status_code == 404


def test_own_sections(client):
    headers = auth(signup(client).json())
    hats = client.post("/sections", headers=headers, json={"name": "Hats"}).json()
    assert hats["custom"] and hats["item_count"] == 0
    add_item(client, headers, section_id=hats["id"])
    assert client.delete(f"/sections/{hats['id']}", headers=headers).status_code == 409
    assert client.delete("/sections/1", headers=headers).status_code == 404  # built-in ones stay
