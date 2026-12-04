"""
Smart-TPS Backend API (FastAPI + Google OR-Tools + SQLite).
Mengimplementasikan seluruh alur DFD P1–P5 & F1–F22 untuk Pilot 20 TPS Kecamatan Kedungkandang, Kota Malang.
"""

from __future__ import annotations
import csv
import io
import json
import os
import random
import tempfile
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from dataset import (
    CITY_REFERENCE,
    DEPOT_TPA,
    KEDUNGKANDANG_BOUNDS,
    KELURAHAN_BPS_POPULATION,
    WIB,
    distance_to_fill_pct,
    fill_to_distance_cm,
)
from db import get_config_dict, get_conn, init_db, mask_contact
from telegram_service import dispatch_telegram_notification
from vrp_solver import haversine_raw_m, solve_smart_tps_vrp

UPLOAD_DIR = (
    Path(tempfile.gettempdir()) / "smart_tps_uploads"
    if os.getenv("VERCEL")
    else Path(__file__).parent / "uploads"
)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


# ---------- Helper evaluasi status & rule engine (P2) ----------

def compute_tps_snapshot(conn) -> list[dict[str, Any]]:
    cfg = get_config_dict(conn)
    alarm_thr = float(cfg.get("alarm_threshold_pct", "80"))
    warn_thr = float(cfg.get("warning_threshold_pct", "60"))
    offline_hrs = float(cfg.get("offline_hours", "3"))
    batt_low = float(cfg.get("battery_low_pct", "20"))
    now = datetime.now(WIB)

    nodes = conn.execute("SELECT * FROM tps_nodes ORDER BY id").fetchall()
    result = []

    for n in nodes:
        latest = conn.execute(
            """
            SELECT * FROM telemetry
            WHERE tps_id = ?
            ORDER BY recorded_at DESC, id DESC
            LIMIT 1
            """,
            (n["id"],),
        ).fetchone()

        if latest is None:
            result.append(
                {
                    **dict(n),
                    "fill_pct": 0.0,
                    "distance_cm": n["bin_height_cm"],
                    "temp_c": 26.0,
                    "battery_pct": 0.0,
                    "rssi_dbm": -120,
                    "snr_db": 0.0,
                    "is_anomaly": 0,
                    "anomaly_reason": None,
                    "recorded_at": None,
                    "hours_since_seen": 999.0,
                    "status": "offline",
                    "status_label": "Offline",
                    "low_battery": True,
                    "volume_m3": 0.0,
                }
            )
            continue

        rec_dt = datetime.fromisoformat(latest["recorded_at"])
        if rec_dt.tzinfo is None:
            rec_dt = rec_dt.replace(tzinfo=WIB)
        hours_since = round((now - rec_dt).total_seconds() / 3600.0, 2)

        node_thr = float(n["alarm_threshold_pct"] or alarm_thr)
        is_offline = hours_since > offline_hrs
        is_anomaly = bool(latest["is_anomaly"])
        fill_pct = float(latest["fill_pct"])
        batt_pct = float(latest["battery_pct"])

        if is_offline:
            status, label = "offline", f"Offline (>{int(offline_hrs)} jam)"
        elif is_anomaly:
            status, label = "anomaly", "Anomali Sensor"
        elif fill_pct >= node_thr:
            status, label = "critical", f"Penuh (≥{int(node_thr)}%)"
        elif fill_pct >= warn_thr:
            status, label = "warning", f"Waspada ({int(warn_thr)}–{int(node_thr)-1}%)"
        else:
            status, label = "safe", "Aman"

        result.append(
            {
                **dict(n),
                "fill_pct": fill_pct,
                "distance_cm": float(latest["distance_cm"]),
                "temp_c": float(latest["temp_c"]),
                "battery_pct": batt_pct,
                "rssi_dbm": int(latest["rssi_dbm"] or -95),
                "snr_db": float(latest["snr_db"] or 6.0),
                "is_anomaly": int(is_anomaly),
                "anomaly_reason": latest["anomaly_reason"],
                "recorded_at": latest["recorded_at"],
                "hours_since_seen": hours_since,
                "status": status,
                "status_label": label,
                "low_battery": batt_pct < batt_low,
                "volume_m3": round(float(n["capacity_m3"]) * (fill_pct / 100.0), 2),
            }
        )
    return result


async def sync_alarms_for_snapshot(conn, notify_new: bool = True) -> list[dict]:
    """Rule engine P2: sinkronkan alarm aktif di D1 dan kirim notifikasi F6 bila alarm baru muncul."""
    snapshot = compute_tps_snapshot(conn)
    now_iso = datetime.now(WIB).isoformat()
    created_notifs = []

    for item in snapshot:
        tps_id = item["id"]
        desired: list[tuple[str, str, str]] = []
        if item["status"] == "critical":
            desired.append(
                (
                    "FULL_THRESHOLD",
                    "critical",
                    f"Keterisian mencapai {item['fill_pct']:.1f}% (≥ ambang {int(item['alarm_threshold_pct'])}%)",
                )
            )
        elif item["status"] == "offline":
            desired.append(
                (
                    "OFFLINE",
                    "warning",
                    f"Node tidak mengirim data selama {item['hours_since_seen']:.1f} jam",
                )
            )
        elif item["status"] == "anomaly":
            desired.append(
                (
                    "ANOMALY",
                    "warning",
                    item["anomaly_reason"] or "Pembacaan di luar rentang 25–200 cm",
                )
            )

        if item["low_battery"] and item["status"] != "offline":
            desired.append(
                (
                    "LOW_BATTERY",
                    "info",
                    f"Baterai node rendah ({item['battery_pct']:.1f}% < 20%)",
                )
            )

        desired_types = {d[0] for d in desired}

        # Tutup alarm lama yang sudah tidak relevan
        active_rows = conn.execute(
            "SELECT id, alarm_type FROM alarms WHERE tps_id = ? AND is_active = 1",
            (tps_id,),
        ).fetchall()
        active_types = set()
        for r in active_rows:
            if r["alarm_type"] not in desired_types:
                conn.execute(
                    "UPDATE alarms SET is_active = 0, resolved_at = ? WHERE id = ?",
                    (now_iso, r["id"]),
                )
            else:
                active_types.add(r["alarm_type"])

        # Buat alarm baru
        for a_type, sev, msg in desired:
            if a_type not in active_types:
                conn.execute(
                    """
                    INSERT INTO alarms (tps_id, alarm_type, severity, message, created_at, is_active)
                    VALUES (?, ?, ?, ?, ?, 1)
                    """,
                    (tps_id, a_type, sev, msg, now_iso),
                )
                if notify_new:
                    notif = await dispatch_telegram_notification(
                        conn,
                        tps_id=tps_id,
                        tps_name=item["name"],
                        kelurahan=item["kelurahan"],
                        fill_pct=item["fill_pct"],
                        alarm_type=a_type,
                        detail=msg,
                    )
                    created_notifs.append(notif)

    conn.commit()
    return created_notifs


# ---------- FastAPI lifespan ----------

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db(force_reset=False)
    conn = get_conn()
    try:
        # Sinkronisasi alarm awal saat pertama kali startup
        cnt = conn.execute("SELECT COUNT(*) FROM alarms").fetchone()[0]
        if cnt == 0:
            await sync_alarms_for_snapshot(conn, notify_new=True)
    finally:
        conn.close()
    yield


app = FastAPI(
    title="Smart-TPS Kota Malang API",
    description="Prototype PoC Pemantauan Keterisian TPS & Rekomendasi Rute Pengangkutan Berbasis IoT (Pilot 20 TPS Kec. Kedungkandang).",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")


# ---------- Pydantic Schemas ----------

class TelemetryIngest(BaseModel):
    tps_id: str
    distance_cm: float | None = None
    fill_pct: float | None = None
    temp_c: float = 27.0
    battery_pct: float = 82.0
    rssi_dbm: int = -92
    snr_db: float = 6.5
    recorded_at: str | None = None
    source: str = "lorawan_uplink"


class RouteRequest(BaseModel):
    min_fill_threshold: float = Field(default=60.0, ge=0.0, le=100.0)
    num_vehicles: int = Field(default=3, ge=1, le=8)
    truck_capacity_m3: float = Field(default=45.0, ge=10.0, le=120.0)


class RitaseConfirmRequest(BaseModel):
    tps_id: str
    truck_id: str = "TRUK-KD-01"
    driver_code: str = "PTG-01"
    note: str = "Pengangkutan selesai dikonfirmasi petugas lapangan."


class ConfigUpdateRequest(BaseModel):
    alarm_threshold_pct: float = Field(default=80.0, ge=50.0, le=98.0)
    warning_threshold_pct: float = Field(default=60.0, ge=30.0, le=85.0)
    offline_hours: float = Field(default=3.0, ge=1.0, le=24.0)
    battery_low_pct: float = Field(default=20.0, ge=5.0, le=50.0)
    telemetry_interval_min: int = Field(default=60, ge=5, le=240)
    telegram_bot_token: str | None = None
    telegram_chat_id: str | None = None
    target_tps_id: str = "ALL"
    actor: str = "admin_dlh_1"


class ReportVerifyRequest(BaseModel):
    status: str = Field(..., pattern="^(Menunggu Verifikasi|Diverifikasi & Dijadwalkan|Selesai Ditangani|Ditolak)$")
    admin_note: str = ""
    verified_by: str = "admin_dlh_1"


class ScenarioRequest(BaseModel):
    scenario: str
    tps_id: str | None = None


# ---------- Health & Overview ----------

@app.get("/api/v1/health")
def health():
    return {"status": "ok", "service": "Smart-TPS Kota Malang API", "timestamp": datetime.now(WIB).isoformat()}


@app.get("/api/v1/overview")
def get_overview():
    conn = get_conn()
    try:
        nodes = compute_tps_snapshot(conn)
        cfg = get_config_dict(conn)
        counts = {"critical": 0, "warning": 0, "safe": 0, "offline": 0, "anomaly": 0}
        low_batt_count = 0
        total_fill_valid = []
        total_vol = 0.0
        for n in nodes:
            counts[n["status"]] = counts.get(n["status"], 0) + 1
            if n["low_battery"]:
                low_batt_count += 1
            if n["status"] not in ("offline", "anomaly"):
                total_fill_valid.append(n["fill_pct"])
                total_vol += n["volume_m3"]

        active_alarms = conn.execute(
            """
            SELECT a.*, t.name as tps_name, t.kelurahan
            FROM alarms a JOIN tps_nodes t ON a.tps_id = t.id
            WHERE a.is_active = 1
            ORDER BY CASE a.severity WHEN 'critical' THEN 1 WHEN 'warning' THEN 2 ELSE 3 END, a.created_at DESC
            """
        ).fetchall()

        pending_reports = conn.execute(
            "SELECT COUNT(*) FROM citizen_reports WHERE status = 'Menunggu Verifikasi'"
        ).fetchone()[0]

        ritase_today = conn.execute("SELECT COUNT(*) FROM ritase_logs").fetchone()[0]

        latest_route = conn.execute(
            "SELECT * FROM routes ORDER BY id DESC LIMIT 1"
        ).fetchone()

        return {
            "city_reference": CITY_REFERENCE,
            "depot": DEPOT_TPA,
            "summary": {
                "total_tps": len(nodes),
                "counts": counts,
                "gateway_down": counts["offline"] >= (len(nodes) / 2),
                "low_battery_count": low_batt_count,
                "avg_fill_pct": round(sum(total_fill_valid) / len(total_fill_valid), 1) if total_fill_valid else 0.0,
                "estimated_volume_m3": round(total_vol, 1),
                "active_alarm_count": len(active_alarms),
                "pending_reports_count": pending_reports,
                "total_ritase_logged": ritase_today,
            },
            "config": {
                "alarm_threshold_pct": float(cfg.get("alarm_threshold_pct", "80")),
                "warning_threshold_pct": float(cfg.get("warning_threshold_pct", "60")),
                "offline_hours": float(cfg.get("offline_hours", "3")),
                "battery_low_pct": float(cfg.get("battery_low_pct", "20")),
                "telemetry_interval_min": int(cfg.get("telemetry_interval_min", "60")),
                "telegram_configured": bool(cfg.get("telegram_bot_token") and cfg.get("telegram_chat_id")),
            },
            "active_alarms": [dict(a) for a in active_alarms],
            "latest_route_summary": {
                "id": latest_route["id"],
                "created_at": latest_route["created_at"],
                "dynamic_distance_km": latest_route["dynamic_distance_km"],
                "static_distance_km": latest_route["static_distance_km"],
                "saved_km": latest_route["saved_km"],
                "saved_pct": latest_route["saved_pct"],
            } if latest_route else None,
        }
    finally:
        conn.close()


# ---------- P1: TPS Nodes & Telemetry ----------

@app.get("/api/v1/tps")
def list_tps():
    conn = get_conn()
    try:
        return {"depot": DEPOT_TPA, "nodes": compute_tps_snapshot(conn)}
    finally:
        conn.close()


@app.get("/api/v1/tps/{tps_id}/history")
def get_tps_history(tps_id: str, hours: int = Query(default=48, ge=6, le=168)):
    conn = get_conn()
    try:
        node = conn.execute("SELECT * FROM tps_nodes WHERE id = ?", (tps_id,)).fetchone()
        if not node:
            raise HTTPException(status_code=404, detail=f"TPS {tps_id} tidak ditemukan.")

        cutoff = (datetime.now(WIB) - timedelta(hours=hours)).isoformat()
        rows = conn.execute(
            """
            SELECT recorded_at, distance_cm, fill_pct, temp_c, battery_pct, rssi_dbm, snr_db, is_anomaly, anomaly_reason, source
            FROM telemetry
            WHERE tps_id = ? AND recorded_at >= ?
            ORDER BY recorded_at ASC
            """,
            (tps_id, cutoff),
        ).fetchall()

        ritase = conn.execute(
            "SELECT * FROM ritase_logs WHERE tps_id = ? ORDER BY confirmed_at DESC LIMIT 10",
            (tps_id,),
        ).fetchall()

        return {
            "node": dict(node),
            "hours": hours,
            "telemetry": [dict(r) for r in rows],
            "ritase": [dict(r) for r in ritase],
        }
    finally:
        conn.close()


@app.post("/api/v1/telemetry")
async def ingest_telemetry(payload: TelemetryIngest):
    """P1: Terima & validasi telemetri LoRaWAN (rentang 25–200 cm, tandai anomali bila di luar rentang)."""
    conn = get_conn()
    try:
        node = conn.execute("SELECT * FROM tps_nodes WHERE id = ?", (payload.tps_id,)).fetchone()
        if not node:
            raise HTTPException(status_code=404, detail=f"TPS {payload.tps_id} tidak terdaftar di registri D3.")

        bin_h = float(node["bin_height_cm"])
        offset = float(node["sensor_offset_cm"])

        if payload.distance_cm is not None:
            dist = round(float(payload.distance_cm), 1)
            fill = payload.fill_pct if payload.fill_pct is not None else distance_to_fill_pct(dist, bin_h, offset)
        elif payload.fill_pct is not None:
            fill = round(max(0.0, min(100.0, float(payload.fill_pct))), 1)
            dist = fill_to_distance_cm(fill, bin_h, offset)
        else:
            raise HTTPException(status_code=400, detail="Harus menyertakan distance_cm atau fill_pct.")

        # Validasi rentang sensor JSN-SR04T (25–200 cm) sesuai DFD P1 & Risiko #1
        is_anomaly = 0
        anomaly_reason = None
        if dist < 25.0:
            is_anomaly = 1
            anomaly_reason = f"Pembacaan {dist} cm di zona buta sensor (<25 cm)"
        elif dist > 200.0:
            is_anomaly = 1
            anomaly_reason = f"Pembacaan {dist} cm melebihi rentang efektif (>200 cm)"

        rec_at = payload.recorded_at or datetime.now(WIB).isoformat()

        conn.execute(
            """
            INSERT INTO telemetry
            (tps_id, recorded_at, distance_cm, fill_pct, temp_c, battery_pct, rssi_dbm, snr_db, is_anomaly, anomaly_reason, source)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.tps_id,
                rec_at,
                dist,
                fill,
                payload.temp_c,
                payload.battery_pct,
                payload.rssi_dbm,
                payload.snr_db,
                is_anomaly,
                anomaly_reason,
                payload.source,
            ),
        )
        notifs = await sync_alarms_for_snapshot(conn, notify_new=True)
        return {
            "accepted": True,
            "tps_id": payload.tps_id,
            "distance_cm": dist,
            "fill_pct": fill,
            "is_anomaly": bool(is_anomaly),
            "anomaly_reason": anomaly_reason,
            "notifications_triggered": notifs,
        }
    finally:
        conn.close()


@app.post("/api/v1/telemetry/import-csv")
async def import_telemetry_csv(file: UploadFile = File(...)):
    """Impor dataset CSV eksternal (kolom: tps_id, fill_pct/distance_cm, temp_c, battery_pct, recorded_at)."""
    content = await file.read()
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="File CSV harus berformat UTF-8.")

    reader = csv.DictReader(io.StringIO(text))
    conn = get_conn()
    imported = 0
    anomalies = 0
    skipped = 0
    try:
        valid_nodes = {
            r["id"]: dict(r)
            for r in conn.execute("SELECT * FROM tps_nodes").fetchall()
        }
        now_iso = datetime.now(WIB).isoformat()

        for row in reader:
            # Dukung nama kolom fleksibel (Smart-TPS maupun dataset Kaggle smart bin)
            tps_id = (row.get("tps_id") or row.get("bin_id") or "").strip()
            if tps_id not in valid_nodes:
                skipped += 1
                continue
            node = valid_nodes[tps_id]
            raw_dist = row.get("distance_cm")
            raw_fill = row.get("fill_pct") or row.get("bin_fill_level") or row.get("fill_level")
            temp_c = float(row.get("temp_c") or row.get("bin_temperature") or 27.0)
            batt = float(row.get("battery_pct") or row.get("battery_level") or 80.0)
            rec_at = (row.get("recorded_at") or row.get("timestamp") or now_iso).strip()

            if raw_dist not in (None, ""):
                dist = float(raw_dist)
                fill = float(raw_fill) if raw_fill not in (None, "") else distance_to_fill_pct(dist, node["bin_height_cm"], node["sensor_offset_cm"])
            elif raw_fill not in (None, ""):
                fill = max(0.0, min(100.0, float(raw_fill)))
                dist = fill_to_distance_cm(fill, node["bin_height_cm"], node["sensor_offset_cm"])
            else:
                skipped += 1
                continue

            is_anom = 1 if (dist < 25.0 or dist > 200.0) else 0
            reason = f"CSV nilai di luar rentang 25–200 cm ({dist} cm)" if is_anom else None
            if is_anom:
                anomalies += 1

            conn.execute(
                """
                INSERT INTO telemetry
                (tps_id, recorded_at, distance_cm, fill_pct, temp_c, battery_pct, is_anomaly, anomaly_reason, source)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'csv_import')
                """,
                (tps_id, rec_at, round(dist, 1), round(fill, 1), temp_c, batt, is_anom, reason),
            )
            imported += 1

        notifs = await sync_alarms_for_snapshot(conn, notify_new=True)
        return {
            "filename": file.filename,
            "imported_rows": imported,
            "anomalies_flagged": anomalies,
            "skipped_rows": skipped,
            "notifications_triggered": len(notifs),
        }
    finally:
        conn.close()


# ---------- Simulator Demo Controls ----------

@app.post("/api/v1/simulator/scenario")
async def run_simulator_scenario(req: ScenarioRequest):
    """Jalankan skenario demo untuk menguji seluruh aturan DFD P1–P2 secara real-time."""
    conn = get_conn()
    now = datetime.now(WIB)
    rng = random.Random()
    try:
        if req.scenario == "reset_seed":
            conn.close()
            init_db(force_reset=True)
            conn2 = get_conn()
            try:
                notifs = await sync_alarms_for_snapshot(conn2, notify_new=True)
                return {"scenario": "reset_seed", "message": "Database & 20 node di-reset ke skenario awal.", "notifications": len(notifs)}
            finally:
                conn2.close()

        nodes = compute_tps_snapshot(conn)

        if req.scenario == "tick_1hour":
            updated = 0
            for n in nodes:
                if n["status"] == "offline":
                    continue
                inc = rng.uniform(3.0, 9.5)
                new_fill = min(98.0, round(n["fill_pct"] + inc, 1))
                new_dist = fill_to_distance_cm(new_fill, n["bin_height_cm"], n["sensor_offset_cm"])
                new_batt = max(10.0, round(n["battery_pct"] - rng.uniform(0.1, 0.5), 1))
                conn.execute(
                    """
                    INSERT INTO telemetry
                    (tps_id, recorded_at, distance_cm, fill_pct, temp_c, battery_pct, rssi_dbm, snr_db, is_anomaly, source)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'simulator_tick')
                    """,
                    (
                        n["id"],
                        now.isoformat(),
                        new_dist,
                        new_fill,
                        round(rng.uniform(25.0, 30.5), 1),
                        new_batt,
                        rng.randint(-105, -82),
                        round(rng.uniform(3.0, 9.2), 1),
                    ),
                )
                updated += 1
            notifs = await sync_alarms_for_snapshot(conn, notify_new=True)
            return {"scenario": "tick_1hour", "message": f"Simulasi uplink 1 jam untuk {updated} node aktif.", "notifications": len(notifs)}

        if req.scenario == "gateway_down":
            stale_ts = (now - timedelta(hours=5)).isoformat()
            # Simulasikan 12 node offline bersamaan akibat gangguan gateway LoRaWAN (Risiko #3)
            target_ids = [n["id"] for n in nodes[:12]]
            for tid in target_ids:
                conn.execute("DELETE FROM telemetry WHERE tps_id = ? AND recorded_at > ?", (tid, stale_ts))
            conn.execute(
                "INSERT INTO audit_logs (actor, action, detail, created_at) VALUES ('rule_engine', 'GATEWAY_DOWN_DETECTED', ?, ?)",
                ("12 dari 20 node offline bersamaan — dugaan gangguan gateway LoRaWAN, aktifkan patroli manual.", now.isoformat()),
            )
            notifs = await sync_alarms_for_snapshot(conn, notify_new=False)
            await dispatch_telegram_notification(
                conn,
                tps_id="GATEWAY-KD01",
                tps_name="Gateway LoRaWAN Kedungkandang",
                kelurahan="Seluruh Kedungkandang",
                fill_pct=0.0,
                alarm_type="OFFLINE",
                detail="Dugaan gangguan Gateway (12/20 node offline bersamaan). Aktifkan SOP patroli manual.",
            )
            conn.commit()
            return {
                "scenario": "gateway_down",
                "message": "Simulasi Gangguan Gateway: 12 dari 20 node offline bersamaan. Sistem membedakan ini dari kerusakan 1 node dan menyarankan patroli manual.",
                "notifications": len(notifs) + 1,
            }

        target_id = req.tps_id or "TPS-KD01"
        node = conn.execute("SELECT * FROM tps_nodes WHERE id = ?", (target_id,)).fetchone()
        if not node:
            raise HTTPException(status_code=404, detail=f"TPS {target_id} tidak ditemukan.")

        if req.scenario == "overflow":
            fill = 94.0
            dist = fill_to_distance_cm(fill, node["bin_height_cm"], node["sensor_offset_cm"])
            conn.execute(
                """
                INSERT INTO telemetry (tps_id, recorded_at, distance_cm, fill_pct, temp_c, battery_pct, is_anomaly, source)
                VALUES (?, ?, ?, ?, 29.2, 81.0, 0, 'simulator_overflow')
                """,
                (target_id, now.isoformat(), dist, fill),
            )
            msg = f"Simulasi meluber: {node['name']} mencapai {fill}% (jarak {dist} cm)."
        elif req.scenario == "anomaly_blindzone":
            conn.execute(
                """
                INSERT INTO telemetry (tps_id, recorded_at, distance_cm, fill_pct, temp_c, battery_pct, is_anomaly, anomaly_reason, source)
                VALUES (?, ?, 16.5, 100.0, 28.4, 78.0, 1, 'Pembacaan 16,5 cm di zona buta sensor (<25 cm)', 'simulator_anomaly')
                """,
                (target_id, now.isoformat()),
            )
            msg = f"Simulasi anomali: {node['name']} membaca 16,5 cm (<25 cm blind zone) — ditolak dari VRP."
        elif req.scenario == "offline":
            stale_ts = (now - timedelta(hours=5)).isoformat()
            conn.execute("DELETE FROM telemetry WHERE tps_id = ? AND recorded_at > ?", (target_id, stale_ts))
            msg = f"Simulasi offline: {node['name']} tidak mengirim uplink selama 5 jam (>3 jam)."
        elif req.scenario == "low_battery":
            fill = 66.0
            dist = fill_to_distance_cm(fill, node["bin_height_cm"], node["sensor_offset_cm"])
            conn.execute(
                """
                INSERT INTO telemetry (tps_id, recorded_at, distance_cm, fill_pct, temp_c, battery_pct, is_anomaly, source)
                VALUES (?, ?, ?, ?, 27.1, 14.0, 0, 'simulator_battery')
                """,
                (target_id, now.isoformat(), dist, fill),
            )
            msg = f"Simulasi baterai kritis: {node['name']} turun ke 14% (<20%)."
        elif req.scenario == "recover_node":
            fill = 35.0
            dist = fill_to_distance_cm(fill, node["bin_height_cm"], node["sensor_offset_cm"])
            conn.execute(
                """
                INSERT INTO telemetry (tps_id, recorded_at, distance_cm, fill_pct, temp_c, battery_pct, is_anomaly, source)
                VALUES (?, ?, ?, ?, 26.8, 92.0, 0, 'simulator_recover')
                """,
                (target_id, now.isoformat(), dist, fill),
            )
            msg = f"Node {node['name']} pulih kembali (normal 35%, baterai 92%)."
        else:
            raise HTTPException(status_code=400, detail=f"Skenario '{req.scenario}' tidak dikenal.")

        notifs = await sync_alarms_for_snapshot(conn, notify_new=True)
        return {"scenario": req.scenario, "tps_id": target_id, "message": msg, "notifications": len(notifs)}
    finally:
        conn.close()


# ---------- P3: VRP OR-Tools & Ritase Petugas ----------

@app.get("/api/v1/fleet")
def list_fleet():
    conn = get_conn()
    try:
        rows = conn.execute("SELECT * FROM fleet ORDER BY id").fetchall()
        return {"fleet": [dict(r) for r in rows]}
    finally:
        conn.close()


@app.post("/api/v1/routes/optimize")
def optimize_routes(req: RouteRequest):
    """P3: Jalankan solver Google OR-Tools CVRP berdasarkan telemetri segar terkini."""
    conn = get_conn()
    try:
        nodes = compute_tps_snapshot(conn)
        fleet = [dict(r) for r in conn.execute("SELECT * FROM fleet ORDER BY id").fetchall()]
        result = solve_smart_tps_vrp(
            all_tps_status=nodes,
            fleet=fleet,
            min_fill_threshold=req.min_fill_threshold,
            num_vehicles=req.num_vehicles,
            truck_capacity_m3=req.truck_capacity_m3,
        )

        now_iso = datetime.now(WIB).isoformat()
        cur = conn.execute(
            """
            INSERT INTO routes
            (created_at, min_fill_threshold, num_vehicles, dynamic_distance_km, static_distance_km,
             saved_km, saved_pct, estimated_fuel_saved_l, routes_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                now_iso,
                req.min_fill_threshold,
                req.num_vehicles,
                result["dynamic"]["total_distance_km"],
                result["static_baseline"]["total_distance_km"],
                result["comparison"]["saved_km"],
                result["comparison"]["saved_pct"],
                result["comparison"]["estimated_fuel_saved_l"],
                json.dumps(result),
            ),
        )
        conn.commit()
        return {"route_plan_id": cur.lastrowid, "created_at": now_iso, **result}
    finally:
        conn.close()


@app.get("/api/v1/routes/latest")
def get_latest_route():
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM routes ORDER BY id DESC LIMIT 1").fetchone()
        if not row:
            # Hitung otomatis pertama kali agar halaman VRP & Petugas langsung terisi
            nodes = compute_tps_snapshot(conn)
            fleet = [dict(r) for r in conn.execute("SELECT * FROM fleet ORDER BY id").fetchall()]
            result = solve_smart_tps_vrp(nodes, fleet, min_fill_threshold=60.0, num_vehicles=3, truck_capacity_m3=45.0)
            now_iso = datetime.now(WIB).isoformat()
            cur = conn.execute(
                """
                INSERT INTO routes
                (created_at, min_fill_threshold, num_vehicles, dynamic_distance_km, static_distance_km,
                 saved_km, saved_pct, estimated_fuel_saved_l, routes_json)
                VALUES (?, 60.0, 3, ?, ?, ?, ?, ?, ?)
                """,
                (
                    now_iso,
                    result["dynamic"]["total_distance_km"],
                    result["static_baseline"]["total_distance_km"],
                    result["comparison"]["saved_km"],
                    result["comparison"]["saved_pct"],
                    result["comparison"]["estimated_fuel_saved_l"],
                    json.dumps(result),
                ),
            )
            conn.commit()
            return {"route_plan_id": cur.lastrowid, "created_at": now_iso, **result}

        data = json.loads(row["routes_json"])
        return {"route_plan_id": row["id"], "created_at": row["created_at"], **data}
    finally:
        conn.close()


@app.post("/api/v1/ritase/confirm")
async def confirm_ritase(req: RitaseConfirmRequest):
    """P3 (F9 -> F10): Petugas mengonfirmasi pengangkutan TPS, catat log ritase & reset keterisian bak."""
    conn = get_conn()
    try:
        nodes = {n["id"]: n for n in compute_tps_snapshot(conn)}
        if req.tps_id not in nodes:
            raise HTTPException(status_code=404, detail=f"TPS {req.tps_id} tidak ditemukan.")

        node = nodes[req.tps_id]
        now_iso = datetime.now(WIB).isoformat()

        conn.execute(
            """
            INSERT INTO ritase_logs (tps_id, truck_id, driver_code, fill_before_pct, volume_m3, confirmed_at, note)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                req.tps_id,
                req.truck_id,
                req.driver_code,
                node["fill_pct"],
                node["volume_m3"],
                now_iso,
                req.note,
            ),
        )

        # Setelah diangkut, keterisian bak turun menjadi ~10% (sisa residu tipis)
        post_fill = round(random.uniform(7.0, 12.0), 1)
        post_dist = fill_to_distance_cm(post_fill, node["bin_height_cm"], node["sensor_offset_cm"])
        conn.execute(
            """
            INSERT INTO telemetry
            (tps_id, recorded_at, distance_cm, fill_pct, temp_c, battery_pct, rssi_dbm, snr_db, is_anomaly, source)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'post_ritase_sensor')
            """,
            (
                req.tps_id,
                now_iso,
                post_dist,
                post_fill,
                node["temp_c"],
                node["battery_pct"],
                node["rssi_dbm"],
                node["snr_db"],
            ),
        )

        conn.execute(
            "INSERT INTO audit_logs (actor, action, detail, created_at) VALUES (?, 'RITASE_CONFIRM', ?, ?)",
            (req.driver_code, f"{req.truck_id} mengangkut {req.tps_id} (sebelum: {node['fill_pct']}% -> {post_fill}%)", now_iso),
        )
        await sync_alarms_for_snapshot(conn, notify_new=False)
        return {
            "confirmed": True,
            "tps_id": req.tps_id,
            "tps_name": node["name"],
            "fill_before_pct": node["fill_pct"],
            "fill_after_pct": post_fill,
            "volume_collected_m3": node["volume_m3"],
            "confirmed_at": now_iso,
        }
    finally:
        conn.close()


@app.get("/api/v1/ritase")
def list_ritase(limit: int = Query(default=30, ge=1, le=200)):
    conn = get_conn()
    try:
        rows = conn.execute(
            """
            SELECT r.*, t.name as tps_name, t.kelurahan
            FROM ritase_logs r JOIN tps_nodes t ON r.tps_id = t.id
            ORDER BY r.confirmed_at DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
        return {"ritase": [dict(r) for r in rows]}
    finally:
        conn.close()


# ---------- P4: Portal Pelaporan Warga (D2 — UU PDP No. 27/2022) ----------

@app.post("/api/v1/reports")
async def create_citizen_report(
    kelurahan: str = Form(...),
    lat: float = Form(...),
    lng: float = Form(...),
    category: str = Form(...),
    description: str = Form(...),
    contact: str | None = Form(default=None),
    has_consent: bool = Form(...),
    photo: UploadFile | None = File(default=None),
):
    """P4 (F11 -> F13): Terima laporan warga dengan validasi koordinat Kedungkandang & persetujuan UU PDP."""
    if not has_consent:
        raise HTTPException(
            status_code=400,
            detail="Persetujuan pemrosesan data sesuai UU No. 27 Tahun 2022 (PDP) wajib dicentang.",
        )

    # Validasi geofence wilayah Kedungkandang (Risiko #9)
    if not (
        KEDUNGKANDANG_BOUNDS["min_lat"] <= lat <= KEDUNGKANDANG_BOUNDS["max_lat"]
        and KEDUNGKANDANG_BOUNDS["min_lng"] <= lng <= KEDUNGKANDANG_BOUNDS["max_lng"]
    ):
        raise HTTPException(
            status_code=400,
            detail="Koordinat berada di luar batas wilayah pilot Kecamatan Kedungkandang.",
        )

    photo_filename = None
    if photo and photo.filename:
        ext = Path(photo.filename).suffix.lower()
        if ext not in (".jpg", ".jpeg", ".png", ".webp"):
            raise HTTPException(status_code=400, detail="Format foto harus JPG, PNG, atau WEBP.")
        photo_filename = f"rpt_{uuid.uuid4().hex[:10]}{ext}"
        data_bytes = await photo.read()
        if len(data_bytes) > 5 * 1024 * 1024:
            raise HTTPException(status_code=400, detail="Ukuran foto maksimal 5 MB.")
        (UPLOAD_DIR / photo_filename).write_bytes(data_bytes)

    conn = get_conn()
    try:
        cnt = conn.execute("SELECT COUNT(*) FROM citizen_reports").fetchone()[0] + 1
        ticket_no = f"TKT-2026-{cnt:04d}"
        now_dt = datetime.now(WIB)
        now_iso = now_dt.isoformat()

        # Deteksi laporan duplikat dalam radius 150 m pada 24 jam terakhir (Risiko #9)
        cutoff_24h = (now_dt - timedelta(hours=24)).isoformat()
        recent_rows = conn.execute(
            "SELECT ticket_no, lat, lng FROM citizen_reports WHERE created_at >= ? AND status != 'Ditolak'",
            (cutoff_24h,),
        ).fetchall()
        is_duplicate = 0
        duplicate_of = None
        for r in recent_rows:
            if haversine_raw_m(lat, lng, float(r["lat"]), float(r["lng"])) <= 150.0:
                is_duplicate = 1
                duplicate_of = r["ticket_no"]
                break

        conn.execute(
            """
            INSERT INTO citizen_reports
            (ticket_no, kelurahan, lat, lng, category, description, photo_filename,
             contact_masked, has_consent, is_duplicate, duplicate_of, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 'Menunggu Verifikasi', ?, ?)
            """,
            (
                ticket_no,
                kelurahan,
                round(lat, 6),
                round(lng, 6),
                category,
                description.strip(),
                photo_filename,
                mask_contact(contact),
                is_duplicate,
                duplicate_of,
                now_iso,
                now_iso,
            ),
        )
        conn.commit()
        return {
            "ticket_no": ticket_no,
            "status": "Menunggu Verifikasi",
            "kelurahan": kelurahan,
            "is_duplicate": bool(is_duplicate),
            "duplicate_of": duplicate_of,
            "created_at": now_iso,
            "privacy_notice": "Kontak disamarkan dan akan dihapus otomatis 90 hari setelah tiket ditutup (UU PDP).",
        }
    finally:
        conn.close()


@app.get("/api/v1/reports")
def list_citizen_reports(role: str = Query(default="admin")):
    """F14: Hanya role admin DLH yang melihat daftar lengkap laporan; publik hanya lihat agregat tanpa kontak."""
    conn = get_conn()
    try:
        rows = conn.execute("SELECT * FROM citizen_reports ORDER BY created_at DESC").fetchall()
        out = []
        for r in rows:
            item = dict(r)
            if role != "admin":
                item.pop("contact_masked", None)
                item.pop("verified_by", None)
            out.append(item)
        return {"reports": out}
    finally:
        conn.close()


@app.get("/api/v1/reports/track/{ticket_no}")
def track_ticket(ticket_no: str):
    """F12: Warga melacak status tiketnya sendiri tanpa menampilkan data pelapor lain."""
    conn = get_conn()
    try:
        row = conn.execute(
            """
            SELECT ticket_no, kelurahan, category, description, status, admin_note, created_at, updated_at, photo_filename
            FROM citizen_reports
            WHERE UPPER(ticket_no) = UPPER(?)
            """,
            (ticket_no.strip(),),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Nomor tiket '{ticket_no}' tidak ditemukan.")
        return dict(row)
    finally:
        conn.close()


@app.patch("/api/v1/reports/{ticket_no}/verify")
def verify_citizen_report(ticket_no: str, req: ReportVerifyRequest):
    """F15: Admin DLH memverifikasi dan memperbarui status tindak lanjut laporan warga."""
    conn = get_conn()
    try:
        row = conn.execute("SELECT id FROM citizen_reports WHERE ticket_no = ?", (ticket_no,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Laporan tidak ditemukan.")

        now_iso = datetime.now(WIB).isoformat()
        conn.execute(
            """
            UPDATE citizen_reports
            SET status = ?, admin_note = ?, verified_by = ?, updated_at = ?
            WHERE ticket_no = ?
            """,
            (req.status, req.admin_note, req.verified_by, now_iso, ticket_no),
        )
        conn.execute(
            "INSERT INTO audit_logs (actor, action, detail, created_at) VALUES (?, 'VERIFY_REPORT', ?, ?)",
            (req.verified_by, f"Tiket {ticket_no} -> {req.status}", now_iso),
        )
        conn.commit()
        return {"ticket_no": ticket_no, "status": req.status, "updated_at": now_iso}
    finally:
        conn.close()


# ---------- P5: Konfigurasi Downlink, Telegram Log & Ekspor Satu Data (F18–F22) ----------

@app.get("/api/v1/config")
def get_system_config():
    conn = get_conn()
    try:
        cfg = get_config_dict(conn)
        downlinks = conn.execute("SELECT * FROM downlink_logs ORDER BY sent_at DESC LIMIT 15").fetchall()
        tg_logs = conn.execute("SELECT * FROM telegram_logs ORDER BY sent_at DESC LIMIT 25").fetchall()
        return {
            "config": {
                "alarm_threshold_pct": float(cfg.get("alarm_threshold_pct", "80")),
                "warning_threshold_pct": float(cfg.get("warning_threshold_pct", "60")),
                "offline_hours": float(cfg.get("offline_hours", "3")),
                "battery_low_pct": float(cfg.get("battery_low_pct", "20")),
                "telemetry_interval_min": int(cfg.get("telemetry_interval_min", "60")),
                "telegram_chat_id": cfg.get("telegram_chat_id", ""),
                "telegram_bot_token_set": bool(cfg.get("telegram_bot_token", "")),
            },
            "downlink_logs": [dict(d) for d in downlinks],
            "telegram_logs": [dict(t) for t in tg_logs],
        }
    finally:
        conn.close()


@app.put("/api/v1/config")
async def update_system_config(req: ConfigUpdateRequest):
    """F18 -> F19 -> F20/F21 -> F2: Ubah ambang alarm & kirim simulasi LoRaWAN downlink konfigurasi."""
    conn = get_conn()
    try:
        now_iso = datetime.now(WIB).isoformat()
        updates = {
            "alarm_threshold_pct": str(req.alarm_threshold_pct),
            "warning_threshold_pct": str(req.warning_threshold_pct),
            "offline_hours": str(req.offline_hours),
            "battery_low_pct": str(req.battery_low_pct),
            "telemetry_interval_min": str(req.telemetry_interval_min),
        }
        if req.telegram_bot_token is not None:
            updates["telegram_bot_token"] = req.telegram_bot_token.strip()
        if req.telegram_chat_id is not None:
            updates["telegram_chat_id"] = req.telegram_chat_id.strip()

        for k, v in updates.items():
            conn.execute(
                "INSERT OR REPLACE INTO system_config (key, value, updated_at) VALUES (?, ?, ?)",
                (k, v, now_iso),
            )

        if req.target_tps_id == "ALL":
            conn.execute(
                "UPDATE tps_nodes SET interval_min = ?, alarm_threshold_pct = ?",
                (req.telemetry_interval_min, req.alarm_threshold_pct),
            )
        else:
            conn.execute(
                "UPDATE tps_nodes SET interval_min = ?, alarm_threshold_pct = ? WHERE id = ?",
                (req.telemetry_interval_min, req.alarm_threshold_pct, req.target_tps_id),
            )

        conn.execute(
            """
            INSERT INTO downlink_logs (target_tps_id, interval_min, alarm_threshold_pct, sent_by, sent_at, status)
            VALUES (?, ?, ?, ?, ?, 'Terkirim (Simulasi LoRaWAN Class A Downlink)')
            """,
            (req.target_tps_id, req.telemetry_interval_min, req.alarm_threshold_pct, req.actor, now_iso),
        )
        conn.execute(
            "INSERT INTO audit_logs (actor, action, detail, created_at) VALUES (?, 'UPDATE_CONFIG_DOWNLINK', ?, ?)",
            (
                req.actor,
                f"Target={req.target_tps_id}, ambang={req.alarm_threshold_pct}%, interval={req.telemetry_interval_min} mnt",
                now_iso,
            ),
        )
        notifs = await sync_alarms_for_snapshot(conn, notify_new=True)
        return {
            "updated": True,
            "target_tps_id": req.target_tps_id,
            "downlink_sent_at": now_iso,
            "notifications_triggered": len(notifs),
        }
    finally:
        conn.close()


@app.get("/api/v1/telegram/logs")
def get_telegram_logs(limit: int = Query(default=30, ge=1, le=100)):
    conn = get_conn()
    try:
        rows = conn.execute("SELECT * FROM telegram_logs ORDER BY sent_at DESC LIMIT ?", (limit,)).fetchall()
        return {"logs": [dict(r) for r in rows]}
    finally:
        conn.close()


def _build_satu_data_rows(conn) -> list[dict[str, Any]]:
    """F22 (Publik): Agregasi per kelurahan — bebas data pribadi pelapor sesuai UU PDP & Risiko #8."""
    nodes = compute_tps_snapshot(conn)
    grouped: dict[str, dict[str, Any]] = {}
    for n in nodes:
        kel = n["kelurahan"]
        g = grouped.setdefault(
            kel,
            {
                "kecamatan": "Kedungkandang",
                "kelurahan": kel,
                "jumlah_tps_pilot": 0,
                "tps_kritis": 0,
                "tps_offline_atau_anomali": 0,
                "total_kapasitas_m3": 0.0,
                "estimasi_volume_terisi_m3": 0.0,
                "_fills": [],
            },
        )
        g["jumlah_tps_pilot"] += 1
        g["total_kapasitas_m3"] += n["capacity_m3"]
        if n["status"] == "critical":
            g["tps_kritis"] += 1
        if n["status"] in ("offline", "anomaly"):
            g["tps_offline_atau_anomali"] += 1
        else:
            g["_fills"].append(n["fill_pct"])
            g["estimasi_volume_terisi_m3"] += n["volume_m3"]

    ritase_by_kel = {
        r["kelurahan"]: r["cnt"]
        for r in conn.execute(
            """
            SELECT t.kelurahan, COUNT(*) as cnt
            FROM ritase_logs r JOIN tps_nodes t ON r.tps_id = t.id
            GROUP BY t.kelurahan
            """
        ).fetchall()
    }

    now_iso = datetime.now(WIB).strftime("%Y-%m-%d %H:%M WIB")
    out = []
    for kel in sorted(grouped.keys()):
        g = grouped[kel]
        avg_fill = round(sum(g["_fills"]) / len(g["_fills"]), 1) if g["_fills"] else 0.0
        pop_bps = KELURAHAN_BPS_POPULATION.get(kel, 0)
        est_ton_hari = round((pop_bps * 0.75) / 1000.0, 2)
        out.append(
            {
                "kecamatan": g["kecamatan"],
                "kelurahan": kel,
                "penduduk_bps_jiwa": pop_bps,
                "estimasi_timbulan_ton_hari": est_ton_hari,
                "jumlah_tps_pilot": g["jumlah_tps_pilot"],
                "rata_rata_keterisian_pct": avg_fill,
                "tps_kritis_ge_80pct": g["tps_kritis"],
                "tps_offline_atau_anomali": g["tps_offline_atau_anomali"],
                "total_kapasitas_m3": round(g["total_kapasitas_m3"], 1),
                "estimasi_volume_terisi_m3": round(g["estimasi_volume_terisi_m3"], 1),
                "total_ritase_tercatat": ritase_by_kel.get(kel, 0),
                "terakhir_diperbarui": now_iso,
            }
        )
    return out


@app.get("/api/v1/audit-logs")
def get_audit_logs(limit: int = Query(default=30, ge=1, le=100)):
    """Riwayat aktivitas & akses sistem (Risiko #4, #5, #8)."""
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return {"logs": [dict(r) for r in rows]}
    finally:
        conn.close()


@app.get("/api/v1/satu-data/agregat")
def satu_data_json():
    """F22 REST API publik untuk integrasi Satu Data Kota Malang (tanpa PII)."""
    conn = get_conn()
    try:
        rows = _build_satu_data_rows(conn)
        return {
            "dataset": "Agregat Keterisian TPS Pilot Kecamatan Kedungkandang — Smart-TPS",
            "classification": "Publik (Non-PII, sesuai UU No. 27/2022)",
            "city_reference": CITY_REFERENCE,
            "generated_at": datetime.now(WIB).isoformat(),
            "schema_version": "1.0",
            "records": rows,
        }
    finally:
        conn.close()


@app.get("/api/v1/satu-data/export.csv")
def satu_data_csv():
    """F22 Ekspor CSV skema tetap untuk Satu Data Kota Malang."""
    conn = get_conn()
    try:
        rows = _build_satu_data_rows(conn)
        conn.execute(
            "INSERT INTO audit_logs (actor, action, detail, created_at) VALUES ('satu_data_api', 'EXPORT_CSV', ?, ?)",
            (f"Ekspor agregat {len(rows)} kelurahan (tanpa PII)", datetime.now(WIB).isoformat()),
        )
        conn.commit()
    finally:
        conn.close()

    buf = io.StringIO()
    if rows:
        writer = csv.DictWriter(buf, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
    buf.seek(0)

    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="smart_tps_kedungkandang_satu_data.csv"'
        },
    )


# Serve built frontend from the same service when frontend/dist exists (Docker / production).
# shortcut: SQLite + uploads live on container disk (reset on free-tier restarts); move to external DB/S3 if persistence across deploys is needed.
FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if FRONTEND_DIST.is_dir() and not os.getenv("VERCEL"):
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")

