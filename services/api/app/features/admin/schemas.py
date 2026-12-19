from datetime import datetime

from pydantic import BaseModel


class Counts(BaseModel):
    users: int
    items: int
    outfits: int
    friendships: int
    wears_this_week: int
    photos_processing: int
    photos_failed: int
    cutouts_ready: int
    cutouts_failed: int
    push_devices: int
    photo_bytes: int
    database_bytes: int | None
    queue_jobs: int | None


class Check(BaseModel):
    name: str
    ok: bool
    detail: str


class Disk(BaseModel):
    pi: str
    mount: str
    size_bytes: float
    free_bytes: float


class Pi(BaseModel):
    name: str
    ready: bool
    cpu: float | None  # 0..1, last 5 minutes
    memory: float | None  # 0..1 used
    temperature: float | None  # °C
    uptime_seconds: float | None


class Overview(BaseModel):
    version: str
    counts: Counts
    checks: list[Check]
    disks: list[Disk]
    pis: list[Pi]


class UserRow(BaseModel):
    id: int
    name: str
    email: str
    city: str | None
    created_at: datetime
    items: int
    outfits: int
    friends: int
    wears_this_week: int
    photo_bytes: int
    push_devices: int


class ProblemItem(BaseModel):
    id: int
    name: str
    owner: str
    photo_status: str
    cutout_status: str
