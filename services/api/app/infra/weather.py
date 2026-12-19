"""Today's weather from Open-Meteo: free, no account or API key, made for apps like this one."""

import json
import logging
import time
import urllib.parse
import urllib.request
from dataclasses import dataclass

log = logging.getLogger(__name__)

GEOCODE = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST = "https://api.open-meteo.com/v1/forecast"
CACHE_SECONDS = 3600

# WMO weather codes, grouped into words people use.
SKIES = [
    (0, "sunny"), (3, "partly cloudy"), (48, "foggy"), (67, "rainy"),
    (77, "snowy"), (82, "rainy"), (86, "snowy"), (99, "stormy"),
]  # fmt: skip


@dataclass
class Weather:
    city: str
    high: float  # °C, how warm it feels at the warmest
    low: float
    rain: int  # chance of rain today, in %
    sky: str  # "sunny", "rainy"…

    @property
    def feel(self) -> str:
        """hot, warm, mild, cool or cold: what the outfit rules look at."""
        for limit, word in [(27, "hot"), (21, "warm"), (15, "mild"), (9, "cool")]:
            if self.high >= limit:
                return word
        return "cold"


_cache: dict[str, tuple[float, Weather | None]] = {}


def today(city: str) -> Weather | None:
    """None when the city isn't found or Open-Meteo can't be reached; ideas then fall back to the season."""
    # shortcut: the cache lives in each api pod's memory; move it to Redis if Open-Meteo ever rate-limits us.
    key = city.strip().lower()
    if key in _cache and time.time() - _cache[key][0] < CACHE_SECONDS:
        return _cache[key][1]
    try:
        weather = _fetch(city.strip())
    except (OSError, ValueError, KeyError, IndexError):
        log.warning("no weather for %r", city, exc_info=True)
        return None  # not cached, so the next visit tries again
    _cache[key] = (time.time(), weather)
    return weather


def _get(url: str, **params) -> dict:
    with urllib.request.urlopen(f"{url}?{urllib.parse.urlencode(params)}", timeout=5) as response:
        return json.load(response)


def _fetch(city: str) -> Weather | None:
    places = _get(GEOCODE, name=city, count=1).get("results")
    if not places:
        return None
    place = places[0]
    day = _get(
        FORECAST,
        latitude=place["latitude"],
        longitude=place["longitude"],
        daily="apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,weather_code",
        timezone="auto",
        forecast_days=1,
    )["daily"]
    code = day["weather_code"][0]
    return Weather(
        city=place["name"],
        high=day["apparent_temperature_max"][0],
        low=day["apparent_temperature_min"][0],
        rain=day["precipitation_probability_max"][0] or 0,
        sky=next(word for limit, word in SKIES if code <= limit),
    )
