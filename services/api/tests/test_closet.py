import json
from io import BytesIO
from pathlib import Path

import pytest
from PIL import Image, ImageDraw
from pillow_heif import from_pillow

from app import settings
from tests.test_users import auth, signup

PNG = b"\x89PNG\r\n\x1a\n fake cut-out"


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


def test_photos_get_a_see_through_cutout(client, monkeypatch, tmp_path):
    from app.features.closet import cutout

    (tmp_path / "model.onnx").touch()
    monkeypatch.setattr(settings, "CUTOUT_MODEL", str(tmp_path / "model.onnx"))
    monkeypatch.setattr(cutout, "cut_out", lambda jpeg: PNG)  # the real model is tested on its own below
    headers = auth(signup(client).json())
    item = add_item(client, headers, photo()).json()
    item = client.get(f"/items/{item['id']}", headers=headers).json()
    assert item["cutout_status"] == "ready"
    answer = client.get(item["cutout_url"])
    assert answer.headers["content-type"] == "image/webp" and answer.content == PNG

    item = client.delete(f"/items/{item['id']}/cutout", headers=headers).json()  # it came out wrong
    assert (item["cutout_status"], item["cutout_url"]) == ("none", None)
    assert client.get(answer.url).status_code == 404

    item = client.post(f"/items/{item['id']}/cutout", headers=headers).json()  # try again
    assert client.get(f"/items/{item['id']}", headers=headers).json()["cutout_status"] == "ready"


def test_keep_the_background_when_asked(client, monkeypatch, tmp_path):
    from app.features.closet import cutout

    (tmp_path / "model.onnx").touch()
    monkeypatch.setattr(settings, "CUTOUT_MODEL", str(tmp_path / "model.onnx"))
    monkeypatch.setattr(cutout, "cut_out", lambda jpeg: PNG)
    headers = auth(signup(client).json())
    item = add_item(client, headers, photo(), remove_background=False).json()
    item = client.get(f"/items/{item['id']}", headers=headers).json()
    assert (item["photo_status"], item["cutout_status"]) == ("ready", "none")


def test_no_model_means_no_cutout(client):
    headers = auth(signup(client).json())
    item = add_item(client, headers, photo()).json()
    item = client.get(f"/items/{item['id']}", headers=headers).json()
    assert (item["photo_status"], item["cutout_status"], item["cutout_url"]) == ("ready", "none", None)
    no_photo = add_item(client, headers).json()
    assert client.post(f"/items/{no_photo['id']}/cutout", headers=headers).status_code == 409


@pytest.mark.skipif(not Path(settings.CUTOUT_MODEL).exists(), reason="model not downloaded")
def test_real_model_cuts_out_a_shirt():
    from app.features.closet import cutout

    img = Image.new("RGB", (600, 600), (235, 235, 230))
    ImageDraw.Draw(img).polygon([(180, 120), (420, 120), (500, 220), (430, 260), (420, 520), (180, 520),
                                 (170, 260), (100, 220)], fill=(200, 40, 50))  # fmt: skip
    out = BytesIO()
    img.save(out, "JPEG")
    cut = Image.open(BytesIO(cutout.cut_out(out.getvalue())))
    assert cut.format == "WEBP" and cut.mode == "RGBA" and cut.size[0] < 600  # trimmed to the shirt
    assert cut.getpixel((cut.size[0] // 2, cut.size[1] // 2))[3] > 200  # the shirt stays solid


def test_wear_tracking(client):
    headers = auth(signup(client).json())
    item = add_item(client, headers).json()
    for day in ["2026-12-01", "2026-12-10", "2026-12-10"]:  # twice on one day counts once
        item = client.post(f"/items/{item['id']}/wears?day={day}", headers=headers).json()
    assert (item["wear_count"], item["last_worn"]) == (2, "2026-12-10")
    listed = client.get("/items", headers=headers).json()[0]
    assert (listed["wear_count"], listed["last_worn"]) == (2, "2026-12-10")

    item = client.delete(f"/items/{item['id']}/wears/2026-12-10", headers=headers).json()  # undo
    assert (item["wear_count"], item["last_worn"]) == (1, "2026-12-01")

    other = auth(signup(client, email="other@example.com").json())
    assert client.post(f"/items/{item['id']}/wears", headers=other).status_code == 404


def test_colours_are_tagged_from_the_photo_when_left_empty(client):
    headers = auth(signup(client).json())
    item = add_item(client, headers, photo(), colors=[]).json()  # the test photo is plain navy
    assert client.get(f"/items/{item['id']}", headers=headers).json()["colors"] == ["navy"]
    item = add_item(client, headers, photo(), colors=["red"]).json()  # the owner's choice always wins
    assert client.get(f"/items/{item['id']}", headers=headers).json()["colors"] == ["red"]


def test_colour_words_for_real_clothes():
    from app.features.closet.colors import colors_of

    def png(*bands):  # a see-through picture with stripes of colour in the middle
        img = Image.new("RGBA", (100, 100), (255, 0, 255, 0))
        for i, rgb in enumerate(bands):
            ImageDraw.Draw(img).rectangle((20, 20 + i * 60 // len(bands), 80, 20 + (i + 1) * 60 // len(bands)),
                                          fill=(*rgb, 255))  # fmt: skip
        out = BytesIO()
        img.save(out, "PNG")
        return out.getvalue()

    assert colors_of(png((88, 104, 128))) == ["blue"]  # faded denim
    assert colors_of(png((92, 96, 60))) == ["green"]  # an olive tank top
    assert colors_of(png((74, 50, 36))) == ["brown"]  # a leather bag
    assert colors_of(png((20, 20, 22))) == ["black"]
    assert colors_of(png((235, 235, 232))) == ["white"]
    assert colors_of(png((215, 195, 160))) == ["beige"]
    assert set(colors_of(png((190, 30, 40), (245, 245, 245)))) == {"red", "white"}  # striped


def test_cutouts_wait_while_the_pi_is_busy(client, monkeypatch, tmp_path):
    from app.features.closet import cutout, tasks

    (tmp_path / "model.onnx").touch()
    monkeypatch.setattr(settings, "CUTOUT_MODEL", str(tmp_path / "model.onnx"))
    monkeypatch.setattr(cutout, "cut_out", lambda jpeg: PNG)
    answers = iter([True, True, False])  # busy, still busy, free
    monkeypatch.setattr(tasks, "cpu_busy", lambda: next(answers))
    headers = auth(signup(client).json())
    item = add_item(client, headers, photo()).json()
    assert client.get(f"/items/{item['id']}", headers=headers).json()["cutout_status"] == "ready"
    assert next(answers, "all used") == "all used"  # it asked three times before cutting


def test_cpu_busy_reads_the_whole_machine():
    from app.features.closet import tasks

    assert tasks.cpu_busy(0.05) in (True, False)


def test_old_png_cutouts_still_show_and_get_shrunk(client, monkeypatch, tmp_path):
    from app.features.closet import cutout, photos, shrink
    from app.infra.storage import get_storage

    (tmp_path / "model.onnx").touch()
    monkeypatch.setattr(settings, "CUTOUT_MODEL", str(tmp_path / "model.onnx"))
    monkeypatch.setattr(cutout, "cut_out", lambda jpeg: PNG)
    headers = auth(signup(client).json())
    item = client.get(f"/items/{add_item(client, headers, photo()).json()['id']}", headers=headers).json()
    # Pretend it was made last week, as a PNG.
    storage, user_id = get_storage(), client.get("/me", headers=headers).json()["id"]
    storage.delete(photos.photo_key(user_id, item["id"], "cutout"))
    old = BytesIO()
    img = Image.new("RGBA", (300, 300), (0, 0, 0, 0))
    ImageDraw.Draw(img).rectangle((50, 50, 250, 250), fill=(200, 40, 50, 255))
    img.save(old, "PNG")
    storage.save(photos.old_cutout_key(user_id, item["id"]), old.getvalue())
    assert client.get(item["cutout_url"]).headers["content-type"] == "image/png"  # still shows before shrink

    assert shrink.shrink()[0] == 1
    answer = client.get(item["cutout_url"])
    assert (
        answer.headers["content-type"] == "image/webp" and Image.open(BytesIO(answer.content)).mode == "RGBA"
    )
    assert shrink.shrink() == (0, 0)  # safe to run again
