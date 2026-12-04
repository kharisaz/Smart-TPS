"""
Lapisan penyimpanan SQLite yang memetakan 3 Data Store DFD:
- D1 (Data Operasional TPS): tps_nodes, telemetry, alarms, routes, ritase_logs
- D2 (Laporan Warga — UU PDP): citizen_reports
- D3 (Konfigurasi Node & Akun): system_config, downlink_logs, telegram_logs, audit_logs
"""

from __future__ import annotations
import json
import os
import sqlite3
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

from dataset import (
    FLEET_DEFAULT,
    INITIAL_CITIZEN_REPORTS,
    TPS_MASTER,
    WIB,
    generate_7day_history,
)

# shortcut: Vercel serverless functions only allow writes in /tmp (ephemeral per warm instance); swap to Turso/Postgres for permanent cloud state.
DB_PATH = (
    Path(tempfile.gettempdir()) / "smart_tps.db"
    if os.getenv("VERCEL")
    else Path(__file__).parent / "smart_tps.db"
)


def get_conn(*, _initializing: bool = False) -> sqlite3.Connection:
    if not _initializing and not DB_PATH.exists():
        init_db(force_reset=False)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


def init_db(force_reset: bool = False) -> None:
    if force_reset:
        for suffix in ("", "-wal", "-shm"):
            p = Path(f"{DB_PATH}{suffix}")
            if p.exists():
                p.unlink()

    conn = get_conn(_initializing=True)
    cur = conn.cursor()

    cur.executescript(
        """
        -- D1: Master TPS & Data Operasional
        CREATE TABLE IF NOT EXISTS tps_nodes (
            id TEXT PRIMARY KEY,
            dev_eui TEXT NOT NULL,
            name TEXT NOT NULL,
            kelurahan TEXT NOT NULL,
            address TEXT NOT NULL,
            lat REAL NOT NULL,
            lng REAL NOT NULL,
            capacity_m3 REAL NOT NULL,
            bin_height_cm REAL NOT NULL,
            sensor_offset_cm REAL NOT NULL DEFAULT 25.0,
            data_origin TEXT NOT NULL,
            interval_min INTEGER NOT NULL DEFAULT 60,
            alarm_threshold_pct REAL NOT NULL DEFAULT 80.0
        );

        CREATE TABLE IF NOT EXISTS telemetry (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            tps_id TEXT NOT NULL,
            recorded_at TEXT NOT NULL,
            distance_cm REAL NOT NULL,
            fill_pct REAL NOT NULL,
            temp_c REAL NOT NULL,
            battery_pct REAL NOT NULL,
            rssi_dbm INTEGER DEFAULT -95,
            snr_db REAL DEFAULT 6.0,
            is_anomaly INTEGER NOT NULL DEFAULT 0,
            anomaly_reason TEXT,
            source TEXT NOT NULL DEFAULT 'lorawan_uplink',
            FOREIGN KEY (tps_id) REFERENCES tps_nodes(id)
        );
        CREATE INDEX IF NOT EXISTS idx_telemetry_tps_time ON telemetry(tps_id, recorded_at DESC);

        CREATE TABLE IF NOT EXISTS alarms (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            tps_id TEXT NOT NULL,
            alarm_type TEXT NOT NULL,
            severity TEXT NOT NULL,
            message TEXT NOT NULL,
            created_at TEXT NOT NULL,
            is_active INTEGER NOT NULL DEFAULT 1,
            resolved_at TEXT,
            FOREIGN KEY (tps_id) REFERENCES tps_nodes(id)
        );

        CREATE TABLE IF NOT EXISTS fleet (
            id TEXT PRIMARY KEY,
            plate TEXT NOT NULL,
            driver_code TEXT NOT NULL,
            capacity_m3 REAL NOT NULL,
            type TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS routes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            created_at TEXT NOT NULL,
            min_fill_threshold REAL NOT NULL,
            num_vehicles INTEGER NOT NULL,
            dynamic_distance_km REAL NOT NULL,
            static_distance_km REAL NOT NULL,
            saved_km REAL NOT NULL,
            saved_pct REAL NOT NULL,
            estimated_fuel_saved_l REAL NOT NULL,
            routes_json TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS ritase_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            tps_id TEXT NOT NULL,
            truck_id TEXT NOT NULL,
            driver_code TEXT NOT NULL,
            fill_before_pct REAL NOT NULL,
            volume_m3 REAL NOT NULL,
            confirmed_at TEXT NOT NULL,
            note TEXT,
            FOREIGN KEY (tps_id) REFERENCES tps_nodes(id)
        );

        -- D2: Laporan Warga (UU PDP No. 27/2022)
        CREATE TABLE IF NOT EXISTS citizen_reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ticket_no TEXT UNIQUE NOT NULL,
            kelurahan TEXT NOT NULL,
            lat REAL NOT NULL,
            lng REAL NOT NULL,
            category TEXT NOT NULL,
            description TEXT NOT NULL,
            photo_filename TEXT,
            contact_masked TEXT,
            has_consent INTEGER NOT NULL DEFAULT 1,
            is_duplicate INTEGER NOT NULL DEFAULT 0,
            duplicate_of TEXT,
            status TEXT NOT NULL DEFAULT 'Menunggu Verifikasi',
            admin_note TEXT,
            verified_by TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        -- D3: Konfigurasi Node, Downlink, Telegram, Audit
        CREATE TABLE IF NOT EXISTS system_config (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS downlink_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            target_tps_id TEXT NOT NULL,
            interval_min INTEGER NOT NULL,
            alarm_threshold_pct REAL NOT NULL,
            sent_by TEXT NOT NULL,
            sent_at TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'Queued (LoRaWAN Class A)'
        );

        CREATE TABLE IF NOT EXISTS telegram_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            tps_id TEXT NOT NULL,
            kelurahan TEXT NOT NULL,
            fill_pct REAL NOT NULL,
            alarm_type TEXT NOT NULL,
            message TEXT NOT NULL,
            delivery_mode TEXT NOT NULL,
            sent_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            actor TEXT NOT NULL,
            action TEXT NOT NULL,
            detail TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
        """
    )

    # Pastikan kolom baru tersedia bila database lama sudah ada
    cols = {r[1] for r in cur.execute("PRAGMA table_info(citizen_reports)").fetchall()}
    if "is_duplicate" not in cols:
        cur.execute("ALTER TABLE citizen_reports ADD COLUMN is_duplicate INTEGER NOT NULL DEFAULT 0")
    if "duplicate_of" not in cols:
        cur.execute("ALTER TABLE citizen_reports ADD COLUMN duplicate_of TEXT")

    # Seed jika masih kosong
    existing = cur.execute("SELECT COUNT(*) FROM tps_nodes").fetchone()[0]
    if existing == 0:
        now = datetime.now(WIB)
        for t in TPS_MASTER:
            cur.execute(
                """
                INSERT INTO tps_nodes
                (id, dev_eui, name, kelurahan, address, lat, lng, capacity_m3,
                 bin_height_cm, sensor_offset_cm, data_origin, interval_min, alarm_threshold_pct)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 60, 80.0)
                """,
                (
                    t["id"],
                    t["dev_eui"],
                    t["name"],
                    t["kelurahan"],
                    t["address"],
                    t["lat"],
                    t["lng"],
                    t["capacity_m3"],
                    t["bin_height_cm"],
                    t["sensor_offset_cm"],
                    t["data_origin"],
                ),
            )

        for f in FLEET_DEFAULT:
            cur.execute(
                "INSERT INTO fleet (id, plate, driver_code, capacity_m3, type) VALUES (?, ?, ?, ?, ?)",
                (f["id"], f["plate"], f["driver_code"], f["capacity_m3"], f["type"]),
            )

        # Seed konfigurasi D3
        defaults = {
            "alarm_threshold_pct": "80",
            "warning_threshold_pct": "60",
            "offline_hours": "3",
            "battery_low_pct": "20",
            "telemetry_interval_min": "60",
            "telegram_bot_token": "",
            "telegram_chat_id": "",
        }
        for k, v in defaults.items():
            cur.execute(
                "INSERT OR REPLACE INTO system_config (key, value, updated_at) VALUES (?, ?, ?)",
                (k, v, now.isoformat()),
            )

        # Seed telemetri 7 hari
        hist_rows = generate_7day_history(now)
        cur.executemany(
            """
            INSERT INTO telemetry
            (tps_id, recorded_at, distance_cm, fill_pct, temp_c, battery_pct,
             rssi_dbm, snr_db, is_anomaly, anomaly_reason, source)
            VALUES (:tps_id, :recorded_at, :distance_cm, :fill_pct, :temp_c, :battery_pct,
                    :rssi_dbm, :snr_db, :is_anomaly, :anomaly_reason, :source)
            """,
            hist_rows,
        )

        # Seed beberapa log ritase 2 hari terakhir
        sample_ritase = [
            ("TPS-KD01", "TRUK-KD-01", "PTG-01", 87.5, 15.8, (now - timedelta(hours=18)).isoformat(), "Ritase pagi reguler"),
            ("TPS-KD02", "TRUK-KD-01", "PTG-01", 91.0, 9.6, (now - timedelta(hours=17)).isoformat(), "TPS Muharto penuh"),
            ("TPS-KD04", "TRUK-KD-02", "PTG-02", 83.2, 23.3, (now - timedelta(hours=16)).isoformat(), "Ritase pagi Sawojajar"),
            ("TPS-KD06", "TRUK-KD-03", "PTG-03", 80.5, 12.9, (now - timedelta(hours=20)).isoformat(), "Angkut TPS 3R Buring"),
            ("TPS-KD10", "TRUK-KD-02", "PTG-02", 84.0, 18.5, (now - timedelta(hours=15)).isoformat(), "Pasar Sawojajar II"),
        ]
        cur.executemany(
            """
            INSERT INTO ritase_logs
            (tps_id, truck_id, driver_code, fill_before_pct, volume_m3, confirmed_at, note)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            sample_ritase,
        )

        # Seed laporan warga (D2)
        for rep in INITIAL_CITIZEN_REPORTS:
            ts_rep = (now - timedelta(hours=rep["hours_ago"])).isoformat()
            cur.execute(
                """
                INSERT INTO citizen_reports
                (ticket_no, kelurahan, lat, lng, category, description, photo_filename,
                 contact_masked, has_consent, status, admin_note, verified_by, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    rep["ticket_no"],
                    rep["kelurahan"],
                    rep["lat"],
                    rep["lng"],
                    rep["category"],
                    rep["description"],
                    rep["contact_masked"],
                    rep["has_consent"],
                    rep["status"],
                    rep["admin_note"],
                    "admin_dlh_1" if rep["status"] != "Menunggu Verifikasi" else None,
                    ts_rep,
                    ts_rep,
                ),
            )

        cur.execute(
            "INSERT INTO audit_logs (actor, action, detail, created_at) VALUES (?, ?, ?, ?)",
            (
                "system",
                "INIT_SEED",
                "Inisialisasi 20 node pilot Kedungkandang + riwayat telemetri 7 hari + data awal D2.",
                now.isoformat(),
            ),
        )

    conn.commit()
    conn.close()


def get_config_dict(conn: sqlite3.Connection) -> dict[str, str]:
    rows = conn.execute("SELECT key, value FROM system_config").fetchall()
    return {r["key"]: r["value"] for r in rows}


def mask_contact(contact: str | None) -> str | None:
    if not contact or not contact.strip():
        return None
    clean = contact.strip()
    if len(clean) <= 6:
        return "****"
    return f"{clean[:4]}-****-{clean[-4:]}"
