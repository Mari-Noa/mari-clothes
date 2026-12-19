"""Disk space and Pi health, read from VictoriaMetrics (the same numbers Grafana shows)."""

import json
import logging
import urllib.parse
import urllib.request

from app import settings
from app.features.admin.schemas import Disk, Pi

log = logging.getLogger(__name__)
REAL_DISKS = '{fstype=~"ext4|xfs|btrfs|vfat|exfat"}'


def query(expr: str) -> list[dict]:
    """One PromQL query; each result is {"metric": {labels}, "value": [time, "number"]}."""
    url = f"{settings.METRICS_URL}/api/v1/query?{urllib.parse.urlencode({'query': expr})}"
    with urllib.request.urlopen(url, timeout=5) as response:
        return json.load(response)["data"]["result"]


def _by_instance(expr: str) -> dict[str, float]:
    return {r["metric"].get("instance", ""): float(r["value"][1]) for r in query(expr)}


def disks_and_pis() -> tuple[list[Disk], list[Pi]]:
    if not settings.METRICS_URL:
        return [], []
    try:
        names = {r["metric"]["instance"]: r["metric"]["nodename"] for r in query("node_uname_info")}
        free = {
            (r["metric"]["instance"], r["metric"]["mountpoint"]): float(r["value"][1])
            for r in query(f"node_filesystem_avail_bytes{REAL_DISKS}")
        }
        disks = [
            Disk(
                pi=names.get(r["metric"]["instance"], r["metric"]["instance"]),
                mount=r["metric"]["mountpoint"],
                size_bytes=float(r["value"][1]),
                free_bytes=free.get((r["metric"]["instance"], r["metric"]["mountpoint"]), 0),
            )
            for r in query(f"node_filesystem_size_bytes{REAL_DISKS}")
            if not r["metric"]["mountpoint"].startswith(("/var/lib/kubelet", "/run"))  # same disk, seen again
        ]
        ready = {r["metric"]["node"]: r["value"][1] == "1"
                 for r in query('kube_node_status_condition{condition="Ready",status="true"}')}  # fmt: skip
        cpu = _by_instance('1 - avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[5m]))')
        memory = _by_instance("1 - node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes")
        temp = _by_instance("max by (instance) (node_thermal_zone_temp)")
        uptime = _by_instance("time() - node_boot_time_seconds")
        pis = [
            Pi(
                name=name,
                ready=ready.get(name, True),
                cpu=cpu.get(instance),
                memory=memory.get(instance),
                temperature=temp.get(instance),
                uptime_seconds=uptime.get(instance),
            )
            for instance, name in sorted(names.items(), key=lambda kv: kv[1])
        ]
        return sorted(disks, key=lambda d: (d.pi, d.mount)), pis
    except (OSError, ValueError, KeyError):
        log.warning("cluster numbers unavailable", exc_info=True)
        return [], []
