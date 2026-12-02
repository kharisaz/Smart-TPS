"""
Layanan Notifikasi Bot Telegram (DFD F6: P2 -> E2).
- Selalu mencatat ke tabel `telegram_logs` agar tampil di panel simulasi Telegram di web.
- Jika `telegram_bot_token` dan `telegram_chat_id` dikonfigurasi (di .env atau menu Konfigurasi),
  mengirim pesan sungguhan via Telegram Bot API (HTTPS).
- Sesuai DFD F6 & Risiko #4: tidak pernah menyertakan data pribadi pelapor.
"""

from __future__ import annotations
import os
import sqlite3
from datetime import datetime

import httpx

from dataset import WIB
from db import get_config_dict


def format_alarm_message(tps_id: str, tps_name: str, kelurahan: str, fill_pct: float, alarm_type: str, detail: str) -> str:
    icon = {
        "FULL_THRESHOLD": "🔴",
        "OFFLINE": "⚫",
        "ANOMALY": "🟠",
        "LOW_BATTERY": "🔋",
    }.get(alarm_type, "⚠️")
    ts_str = datetime.now(WIB).strftime("%d %b %Y %H:%M WIB")
    return (
        f"{icon} [SMART-TPS DLH MALANG]\n"
        f"Kode: {tps_id} ({tps_name})\n"
        f"Kelurahan: {kelurahan}, Kec. Kedungkandang\n"
        f"Status: {detail} (Keterisian: {fill_pct:.1f}%)\n"
        f"Waktu: {ts_str}\n"
        f"Tindakan: Cek daftar prioritas di Web Petugas."
    )


async def dispatch_telegram_notification(
    conn: sqlite3.Connection,
    tps_id: str,
    tps_name: str,
    kelurahan: str,
    fill_pct: float,
    alarm_type: str,
    detail: str,
) -> dict:
    cfg = get_config_dict(conn)
    token = (cfg.get("telegram_bot_token") or os.getenv("TELEGRAM_BOT_TOKEN") or "").strip()
    chat_id = (cfg.get("telegram_chat_id") or os.getenv("TELEGRAM_CHAT_ID") or "").strip()

    msg = format_alarm_message(tps_id, tps_name, kelurahan, fill_pct, alarm_type, detail)
    mode = "Simulasi Panel Web"

    if token and chat_id:
        try:
            async with httpx.AsyncClient(timeout=6.0) as client:
                resp = await client.post(
                    f"https://api.telegram.org/bot{token}/sendMessage",
                    json={"chat_id": chat_id, "text": msg},
                )
                if resp.status_code == 200:
                    mode = "Telegram Bot API (Terkirim)"
                else:
                    mode = f"Simulasi (Bot API HTTP {resp.status_code})"
        except Exception as exc:
            mode = f"Simulasi (Gagal koneksi Bot API: {type(exc).__name__})"

    now_iso = datetime.now(WIB).isoformat()
    conn.execute(
        """
        INSERT INTO telegram_logs (tps_id, kelurahan, fill_pct, alarm_type, message, delivery_mode, sent_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (tps_id, kelurahan, fill_pct, alarm_type, msg, mode, now_iso),
    )
    return {
        "tps_id": tps_id,
        "kelurahan": kelurahan,
        "fill_pct": fill_pct,
        "alarm_type": alarm_type,
        "message": msg,
        "delivery_mode": mode,
        "sent_at": now_iso,
    }
