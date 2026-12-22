import random
from datetime import date

from app.features.closet.models import Item
from app.features.outfits import suggest
from app.infra import weather
from app.infra.weather import Weather
from tests.test_closet import add_item
from tests.test_users import auth, signup

TOPS, BOTTOMS, DRESSES, COATS, SHOES = 1, 2, 3, 4, 5  # built-in section ids, in their order


def test_colour_rules():
    assert suggest.pair_score(["brown"], ["brown"]) == 2  # tonal: the same colour
    assert suggest.pair_score(["black"], ["beige"]) == 2  # two neutrals
    assert suggest.pair_score(["black"], ["red"]) == 1.5  # a neutral goes with anything
    assert suggest.pair_score(["red"], ["pink"]) == 1  # both warm
    assert suggest.pair_score(["red"], ["green"]) == suggest.CLASH
    assert suggest.pair_score(["multicolor"], ["green"]) == suggest.CLASH
    assert suggest.pair_score(["gold"], ["silver"]) == -1  # mixed metals
    assert suggest.pair_score([], ["green"]) == 1  # no colours given: neutral-ish
    assert suggest.style_score(["work"], ["work", "everyday"]) == 1
    assert suggest.style_score(["sport"], ["party"]) == suggest.CLASH
    assert suggest.style_score([], ["sport"]) == 0
    assert (
        suggest.season_of(date(2026, 12, 19)) == "winter" and suggest.season_of(date(2026, 7, 1)) == "summer"
    )


def test_engine_never_mixes_a_dress_with_a_locked_top():
    items = [
        Item(id=1, colors=["white"], tags=[], seasons=[]),
        Item(id=2, colors=["blue"], tags=[], seasons=[]),
        Item(id=3, colors=["black"], tags=[], seasons=[]),
    ]
    slot_of = {1: "top", 2: "bottom", 3: "dress"}
    request = suggest.Request(locked=items[0], count=5)
    results = suggest.suggest(items, slot_of, request, random.Random(1))
    assert [[i.id for i in s.items] for s in results] == [[1, 2]]
    assert results[0].reason.startswith("Built around")


def test_ideas_keep_one_style_and_one_colour_story():
    items = [
        Item(id=1, name="Blazer top", colors=["white"], tags=["work"], seasons=[]),
        Item(id=2, name="Gym top", colors=["green"], tags=["sport"], seasons=[]),
        Item(id=3, name="Suit trousers", colors=["black"], tags=["work"], seasons=[]),
        Item(id=4, name="Running shoes", colors=["green"], tags=["sport"], seasons=[]),
        Item(id=5, name="Loafers", colors=["black"], tags=["work"], seasons=[]),
        Item(id=6, name="Red bag", colors=["red"], tags=[], seasons=[]),
    ]
    slots = {1: "top", 2: "top", 3: "bottom", 4: "shoes", 5: "shoes", 6: "bag"}
    best = suggest.suggest(items, slots, suggest.Request(count=5), random.Random(1))
    assert {i.name for i in best[0].items} == {"Blazer top", "Suit trousers", "Loafers", "Red bag"}
    assert "All work pieces" in best[0].reason and "One pop of red" in best[0].reason
    assert all(
        s.score > suggest.CLASH + 1 for s in best
    )  # no gym top with suit trousers while better ideas exist
    clash_only = suggest.suggest([items[1], items[2]], slots, suggest.Request(), random.Random(1))
    assert len(clash_only) == 1  # but a closet that can only clash still gets an idea

    # The only shoes are gym shoes: a work outfit goes without, instead of wearing them.
    no_loafers = [i for i in items if i.id != 5]
    work = suggest.suggest(no_loafers, slots, suggest.Request(), random.Random(1))
    assert {i.name for i in work[0].items} == {"Blazer top", "Suit trousers", "Red bag"}

    # Saving an outfit teaches it: the pieces you saved together win a close call.
    tees = [
        Item(id=1, colors=["white"], tags=[], seasons=[]),
        Item(id=2, colors=["white"], tags=[], seasons=[]),
    ]
    pants = Item(id=3, colors=["black"], tags=[], seasons=[])
    liked = {frozenset((2, 3)): 2}
    picks = suggest.suggest(
        [*tees, pants], {1: "top", 2: "top", 3: "bottom"}, suggest.Request(liked=liked), random.Random(1)
    )
    assert [i.id for i in picks[0].items] == [2, 3] and "Like outfits you saved" in picks[0].reason


def test_suggestions(client):
    headers = auth(signup(client).json())
    assert client.get("/outfits/suggestions", headers=headers).json() == []  # empty closet, no ideas
    top = add_item(
        client, headers, name="White tee", section_id=TOPS, colors=["white"], tags=["everyday"], seasons=[]
    ).json()
    add_item(
        client, headers, name="Jeans", section_id=BOTTOMS, colors=["blue"], tags=["everyday"], seasons=[]
    )
    add_item(client, headers, name="Sneakers", section_id=SHOES, colors=["white"], tags=[], seasons=[])
    add_item(
        client, headers, name="Gym shorts", section_id=BOTTOMS, colors=["black"], tags=["sport"], seasons=[]
    )
    add_item(
        client, headers, name="Silk dress", section_id=DRESSES, colors=["red"], tags=["party"], seasons=[]
    )

    ideas = client.get("/outfits/suggestions?count=10", headers=headers).json()
    names = [sorted(i["name"] for i in idea["items"]) for idea in ideas]
    assert ["Jeans", "Sneakers", "White tee"] in names and ["Silk dress", "Sneakers"] in names
    assert all(idea["reason"] for idea in ideas)

    # An occasion keeps only items with that tag (or no tags at all).
    work = client.get("/outfits/suggestions?tag=sport&count=10", headers=headers).json()
    assert {i["name"] for idea in work for i in idea["items"]} <= {"Gym shorts", "Sneakers"}

    # "What goes with this?": the tee is in every idea, and no dress.
    with_tee = client.get(f"/outfits/suggestions?item_id={top['id']}&count=10", headers=headers).json()
    assert with_tee and all(top["id"] in [i["id"] for i in idea["items"]] for idea in with_tee)
    assert not any(i["name"] == "Silk dress" for idea in with_tee for i in idea["items"])


def test_items_in_custom_sections_are_not_used_for_ideas(client):
    headers = auth(signup(client).json())
    hats = client.post("/sections", headers=headers, json={"name": "Hats"}).json()
    hat = add_item(client, headers, name="Cap", section_id=hats["id"]).json()
    assert client.get(f"/outfits/suggestions?item_id={hat['id']}", headers=headers).status_code == 422
    assert client.get("/outfits/suggestions?item_id=999", headers=headers).status_code == 404


def test_saved_outfits(client):
    noa = auth(signup(client).json())
    tee = add_item(client, noa, name="Tee", section_id=TOPS).json()
    jeans = add_item(client, noa, name="Jeans", section_id=BOTTOMS).json()

    outfit = client.post("/outfits", headers=noa, json={"item_ids": [tee["id"], jeans["id"]]}).json()
    assert outfit["name"] == "My outfit" and [i["name"] for i in outfit["items"]] == ["Tee", "Jeans"]
    assert [i["slot"] for i in outfit["items"]] == ["top", "bottom"]  # where each piece goes in the picture
    patched = client.patch(f"/outfits/{outfit['id']}", headers=noa, json={"name": "Friday", "favorite": True})
    assert patched.json()["favorite"] is True and patched.json()["name"] == "Friday"

    # Deleting an item takes it out of the outfit, the outfit stays.
    client.delete(f"/items/{tee['id']}", headers=noa)
    assert [i["name"] for i in client.get("/outfits", headers=noa).json()[0]["items"]] == ["Jeans"]

    # Nobody else sees or touches it, or saves someone else's items.
    dana = auth(signup(client, email="dana@example.com").json())
    assert client.get("/outfits", headers=dana).json() == []
    assert client.patch(f"/outfits/{outfit['id']}", headers=dana, json={"favorite": False}).status_code == 404
    assert client.post("/outfits", headers=dana, json={"item_ids": [jeans["id"]]}).status_code == 404

    assert client.delete(f"/outfits/{outfit['id']}", headers=noa).status_code == 204
    assert client.get("/outfits", headers=noa).json() == []


def test_weather_words():
    feel = lambda high: Weather("Tel Aviv", high, high - 8, 0, "sunny").feel
    assert [feel(t) for t in (31, 23, 17, 11, 4)] == ["hot", "warm", "mild", "cool", "cold"]


def test_weather_picks_the_clothes():
    items = [
        Item(id=1, name="Linen top", colors=["white"], tags=[], seasons=["summer"]),
        Item(id=2, name="Wool jumper", colors=["grey"], tags=[], seasons=["winter"]),
        Item(id=3, name="Jeans", colors=["blue"], tags=[], seasons=[]),
        Item(id=4, name="Rain coat", colors=["navy"], tags=[], seasons=[]),
    ]
    slots = {1: "top", 2: "top", 3: "bottom", 4: "coat"}

    def ideas(w):
        request = suggest.Request(weather=w, count=5)
        return [{i.name for i in s.items} for s in suggest.suggest(items, slots, request, random.Random(1))]

    hot = ideas(Weather("Eilat", 34, 26, 0, "sunny"))
    assert hot == [{"Linen top", "Jeans"}]  # no jumper, no coat
    cold = ideas(Weather("Safed", 5, 1, 0, "sunny"))
    assert cold == [{"Wool jumper", "Jeans", "Rain coat"}]
    rainy_summer = ideas(Weather("Haifa", 28, 22, 80, "rainy"))
    assert rainy_summer == [{"Linen top", "Jeans", "Rain coat"}]  # rain brings the coat out


def test_outfit_of_the_day(client, monkeypatch):
    calls = []
    monkeypatch.setattr(weather, "_cache", {})
    monkeypatch.setattr(
        weather, "_fetch", lambda city: calls.append(city) or Weather(city, 30, 22, 10, "sunny")
    )
    headers = auth(signup(client).json())
    add_item(client, headers, name="Tee", section_id=TOPS, colors=["white"], tags=[], seasons=[])
    add_item(
        client, headers, name="Shorts", section_id=BOTTOMS, colors=["beige"], tags=[], seasons=["summer"]
    )

    today = client.get("/outfits/today", headers=headers).json()
    assert today["weather"] is None and calls == []  # no city on the profile yet

    client.patch("/me", headers=headers, json={"city": "Tel Aviv"})
    today = client.get("/outfits/today", headers=headers).json()
    assert today["weather"]["feel"] == "hot" and today["weather"]["city"] == "Tel Aviv"
    assert today["ideas"][0]["reason"].startswith("For 30° and sunny in Tel Aviv")
    client.get("/outfits/today", headers=headers)
    assert calls == ["Tel Aviv"]  # the second visit used the cached forecast


def test_no_forecast_falls_back_to_the_season(client, monkeypatch):
    monkeypatch.setattr(weather, "_cache", {})

    def offline(city):
        raise OSError("no network")

    monkeypatch.setattr(weather, "_fetch", offline)
    headers = auth(signup(client).json())
    client.patch("/me", headers=headers, json={"city": "Tel Aviv"})
    add_item(client, headers, name="Tee", section_id=TOPS, colors=["white"], tags=[], seasons=[])
    add_item(client, headers, name="Jeans", section_id=BOTTOMS, colors=["blue"], tags=[], seasons=[])
    today = client.get("/outfits/today", headers=headers).json()
    assert today["weather"] is None and len(today["ideas"]) == 1


def test_open_meteo_answers_are_read_right(monkeypatch):
    answers = {
        weather.GEOCODE: {"results": [{"name": "Tel Aviv", "latitude": 32.08, "longitude": 34.78}]},
        weather.FORECAST: {
            "daily": {
                "time": ["2026-12-20"],
                "apparent_temperature_max": [19.4],
                "apparent_temperature_min": [11.2],
                "precipitation_probability_max": [70],
                "weather_code": [61],
            }
        },
    }
    monkeypatch.setattr(weather, "_get", lambda url, **params: answers[url])
    assert weather._fetch("tel aviv") == Weather("Tel Aviv", 19.4, 11.2, 70, "rainy")
    answers[weather.GEOCODE] = {}  # a city Open-Meteo doesn't know
    assert weather._fetch("Atlantis") is None


def test_packing_list_for_a_trip(client, monkeypatch):
    start = date.today()
    hot = Weather("Rome", 30, 22, 10, "sunny")
    # Open-Meteo knows the first two days; the third is "too far ahead", so it follows the season.
    monkeypatch.setattr(
        weather, "_days", lambda city, **when: [(start, hot), (date.fromordinal(start.toordinal() + 1), hot)]
    )
    headers = auth(signup(client).json())
    add_item(client, headers, name="Tee", section_id=TOPS, colors=["white"], tags=[], seasons=["summer"])
    add_item(
        client, headers, name="Shorts", section_id=BOTTOMS, colors=["beige"], tags=[], seasons=["summer"]
    )
    add_item(client, headers, name="Sneakers", section_id=SHOES, colors=["white"], tags=[], seasons=[])
    add_item(client, headers, name="Parka", section_id=COATS, colors=["black"], tags=[], seasons=["winter"])
    end = date.fromordinal(start.toordinal() + 2)

    trip = client.get(f"/outfits/packing?city=rome&start={start}&end={end}", headers=headers).json()
    assert trip["city"] == "Rome" and len(trip["days"]) == 3
    assert trip["days"][0]["weather"]["feel"] == "hot" and trip["days"][2]["weather"] is None
    assert {i["name"] for i in trip["days"][0]["items"]} == {"Tee", "Shorts", "Sneakers"}  # no parka at 30°
    names = [i["name"] for i in trip["pack"]]
    assert len(names) == len(set(names)) and names[:2] == ["Tee", "Shorts"]  # each piece once, tops first

    too_long = f"/outfits/packing?city=rome&start={start}&end={date.fromordinal(start.toordinal() + 20)}"
    assert client.get(too_long, headers=headers).status_code == 422
    no_city = client.get(f"/outfits/packing?start={start}&end={end}", headers=headers)
    assert no_city.status_code == 422  # no city given and none on the profile


def test_built_outfits_keep_their_layout(client):
    headers = auth(signup(client).json())
    tee = add_item(client, headers, name="Tee", section_id=TOPS).json()
    jeans = add_item(client, headers, name="Jeans", section_id=BOTTOMS).json()
    layout = {str(tee["id"]): [0.1, 0.05, 0.5], str(jeans["id"]): [0.3, 0.4, 0.6, -30.0]}  # jeans turned
    outfit = client.post(
        "/outfits", headers=headers, json={"item_ids": [tee["id"], jeans["id"]], "layout": layout}
    )
    assert outfit.status_code == 201 and outfit.json()["layout"] == layout
    assert client.get("/outfits", headers=headers).json()[0]["layout"] == layout

    off_board = {str(tee["id"]): [1.5, 0, 0.5]}
    assert (
        client.post(
            "/outfits", headers=headers, json={"item_ids": [tee["id"]], "layout": off_board}
        ).status_code
        == 422
    )
    spun = {str(tee["id"]): [0, 0, 0.5, 400]}
    assert (
        client.post("/outfits", headers=headers, json={"item_ids": [tee["id"]], "layout": spun}).status_code
        == 422
    )
    stranger = {"999": [0, 0, 0.5]}
    assert (
        client.post(
            "/outfits", headers=headers, json={"item_ids": [tee["id"]], "layout": stranger}
        ).status_code
        == 422
    )


def test_warmth_patterns_and_metals():
    pick = lambda items, slots, **kw: [
        {i.name for i in s.items}
        for s in suggest.suggest(items, slots, suggest.Request(count=5, **kw), random.Random(1))
    ]
    # Warmth (optional): a light top stays home on a cold day, a warm one on a hot day; no warmth always fits.
    tops = [
        Item(id=1, name="Linen shirt", colors=["white"], tags=[], seasons=[], warmth="light"),
        Item(id=2, name="Wool jumper", colors=["grey"], tags=[], seasons=[], warmth="warm"),
        Item(id=3, name="Jeans", colors=["navy"], tags=[], seasons=[]),
    ]
    slots = {1: "top", 2: "top", 3: "bottom"}
    assert pick(tops, slots, weather=Weather("Safed", 6, 2, 0, "sunny")) == [{"Wool jumper", "Jeans"}]
    assert pick(tops, slots, weather=Weather("Eilat", 33, 27, 0, "sunny")) == [{"Linen shirt", "Jeans"}]

    # A swingy day (14° to 26°) brings a layer, even with no rain.
    coat = Item(id=4, name="Denim jacket", colors=["navy"], tags=[], seasons=[])
    swing = suggest.suggest(
        [*tops, coat],
        {**slots, 4: "coat"},
        suggest.Request(weather=Weather("Jerusalem", 26, 14, 0, "sunny")),
        random.Random(1),
    )
    assert "Denim jacket" in {i.name for i in swing[0].items} and "14° morning" in swing[0].reason

    # One pattern per outfit; a pattern's "multicolor" doesn't count as a clash.
    patterned = [
        Item(id=1, name="Leopard top", colors=["brown", "multicolor"], tags=[], seasons=[], pattern="animal"),
        Item(id=2, name="Striped skirt", colors=["navy", "white"], tags=[], seasons=[], pattern="stripes"),
        Item(id=3, name="Black jeans", colors=["black"], tags=[], seasons=[]),
    ]
    looks = suggest.suggest(
        patterned, {1: "top", 2: "bottom", 3: "bottom"}, suggest.Request(), random.Random(1)
    )
    assert {i.name for i in looks[0].items} == {"Leopard top", "Black jeans"}
    assert "One animal piece" in looks[0].reason

    # Metals: gold goes with gold.
    assert suggest.metal_score(["brown", "gold"], ["gold"]) == 0.5
    assert suggest.metal_score(["black", "silver"], ["gold"]) == -1
    assert suggest.metal_score(["black"], ["gold"]) == 0


def test_thumbs_down_teaches_it(client):
    headers = auth(signup(client).json())
    tee = add_item(client, headers, name="Tee", section_id=TOPS, colors=["white"], tags=[], seasons=[]).json()
    jeans = add_item(client, headers, name="Jeans", section_id=BOTTOMS, colors=["blue"], tags=[], seasons=[])
    jeans = jeans.json()
    ideas = client.get("/outfits/suggestions", headers=headers).json()
    assert len(ideas) == 1

    no = client.post("/outfits/dislikes", headers=headers, json={"item_ids": [tee["id"], jeans["id"]]})
    assert no.status_code == 204
    assert client.get("/outfits/suggestions", headers=headers).json() == []  # that exact outfit is gone
    assert client.post("/outfits/dislikes", headers=headers, json={"item_ids": [999]}).status_code == 404

    # Warmth and pattern are optional, and can be set and cleared.
    item = client.patch(
        f"/items/{tee['id']}", headers=headers, json={"warmth": "light", "pattern": "stripes"}
    )
    assert item.json()["warmth"] == "light" and item.json()["pattern"] == "stripes"
    cleared = client.patch(f"/items/{tee['id']}", headers=headers, json={"pattern": None}).json()
    assert cleared["pattern"] is None and cleared["warmth"] == "light"
    assert client.patch(f"/items/{tee['id']}", headers=headers, json={"warmth": "toasty"}).status_code == 422


def plain(id, **fields):
    return Item(
        id=id, colors=fields.pop("colors", ["black"]), tags=fields.pop("tags", []), seasons=[], **fields
    )


def test_wear_history_rotates_the_closet():
    from types import SimpleNamespace

    from app.features.outfits.service import OutfitService

    today = date(2026, 12, 22)
    worn = [(1, date(2026, 12, 21)), (2, date(2026, 12, 21)), (3, date(2026, 11, 1))]
    repo = SimpleNamespace(outfits=lambda _: [], dislikes=lambda _: [], wears=lambda _: worn)
    taste = OutfitService(repo, today=today)._taste(1)
    assert taste["fresh"] == {1: -1.5, 2: -1.5, 3: 0.4} and taste["forgotten"] == {3}
    assert taste["liked"] == {frozenset((1, 2)): 1}  # worn together on the same day

    # Yesterday's top loses to one that hasn't been out for a month, and the idea says so.
    items = [plain(1, name="Black tee"), plain(3, name="Black shirt"), plain(4, name="Black jeans")]
    slots = {1: "top", 3: "top", 4: "bottom"}
    request = suggest.Request(fresh=taste["fresh"], forgotten=taste["forgotten"])
    best = suggest.suggest(items, slots, request, random.Random(1))[0]
    assert [i.id for i in best.items] == [3, 4] and "black shirt hasn't been out in a while" in best.reason


def test_ideas_dont_repeat_the_same_pieces():
    items = [plain(1), plain(2), plain(3), plain(4)]
    slots = {1: "top", 2: "top", 3: "bottom", 4: "bottom"}
    ideas = suggest.suggest(items, slots, suggest.Request(count=3), random.Random(1))
    first, second = ({i.id for i in s.items} for s in ideas[:2])
    assert not first & second  # two whole different outfits before any piece comes back
    assert len(ideas) == 3  # and then the closet's other combinations fill in


def test_weekdays_lean_to_work_pieces():
    items = [plain(1, tags=["work"]), plain(2, tags=["everyday"]), plain(3)]
    slots = {1: "top", 2: "top", 3: "bottom"}
    for day, top in (("weekday", 1), ("weekend", 2)):
        best = suggest.suggest(items, slots, suggest.Request(day=day), random.Random(1))[0]
        assert best.items[0].id == top
    assert (
        "Ready for a work day"
        in suggest.suggest(items, slots, suggest.Request(day="weekday"), random.Random(1))[0].reason
    )


def test_rain_leaves_delicate_pieces_home():
    suede = plain(3, name="Suede boots", rain_ok=False)
    items = [plain(1), plain(2), suede, plain(4, name="Rubber boots")]
    slots = {1: "top", 2: "bottom", 3: "shoes", 4: "shoes"}
    wet = Weather(city="Tel Aviv", high=16, low=12, rain=80, sky="rainy")
    ideas = suggest.suggest(items, slots, suggest.Request(weather=wet, count=5), random.Random(1))
    assert all(suede not in s.items for s in ideas) and "Nothing that minds the rain" in ideas[0].reason
    # The only dress minds the rain: it still comes, rather than no outfit at all.
    dress = plain(5, rain_ok=False)
    assert suggest.suggest([dress], {5: "dress"}, suggest.Request(weather=wet), random.Random(1))


def test_a_big_closet_still_finds_the_best_match():
    tops = [plain(i) for i in range(1, 61)]
    bottoms = [plain(i) for i in range(100, 160)]
    slots = {i.id: "top" for i in tops} | {i.id: "bottom" for i in bottoms}
    request = suggest.Request(count=1, liked={frozenset((60, 159)): 2})  # one pair you saved, out of 3,600
    best = suggest.suggest(tops + bottoms, slots, request, random.Random(1))[0]
    assert {i.id for i in best.items} == {60, 159}  # 400 random tries used to miss it most of the time
