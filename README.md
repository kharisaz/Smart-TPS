# Smart-TPS Kota Malang — Software Prototype (PoC)

Prototype sistem pemantauan keterisian TPS dan rekomendasi rute pengangkutan sampah berbasis IoT untuk **Pilot 20 TPS Kecamatan Kedungkandang, Kota Malang** (Kelompok 20 — Mata Kuliah Teknologi Smart City, ITS).

## Komponen Utama
- **Backend (`backend/`):** Python FastAPI + SQLite (`smart_tps.db` dibuat otomatis saat pertama dijalankan) + **Google OR-Tools (CVRP)** + rute jalan raya **OSRM (OpenStreetMap)** + layanan notifikasi Bot Telegram (simulasi panel web atau token BotFather opsional).
- **Frontend (`frontend/`):** React + TypeScript + Tailwind CSS v4 + Leaflet GIS + Recharts.
- **Dataset Hybrid:** 10 TPS eksisting dari studi GIS Malang & jurnal *PURE UB (2020)* + 10 titik ekspansi kelurahan prioritas + koordinat riil **TPA Supit Urang** + data penduduk resmi **BPS 12 kelurahan**, dilengkapi riwayat telemetri dummy terkalibrasi 7 hari dan fitur **Impor CSV Eksternal**.

## Instalasi Pertama Kali (Setelah Clone)
```bash
# 1. Setup Backend Python
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt

# 2. Setup Frontend Node.js
npm --prefix frontend install
```

## Menjalankan Aplikasi
```bash
chmod +x start.sh
./start.sh
```
Lalu buka browser ke `http://127.0.0.1:5173` (dokumentasi API Swagger: `http://127.0.0.1:8000/docs`).
