"""
Dataset hybrid (spasial riil Kota Malang + telemetri dummy terkalibrasi)
untuk prototype Smart-TPS — Pilot 20 TPS Kecamatan Kedungkandang, Kota Malang.

Sumber data riil/literatur:
- Satu Data Kota Malang (2024): Timbulan Kedungkandang 164,01 ton/hari (kota: 731,29 ton/hari)
- BPS Kota Malang (2026): Penduduk Kedungkandang 219.147 jiwa, kepadatan 5.499 jiwa/km²
- Studi GIS Malang & Jurnal PURE UB Vol. 9 No. 3 (2020): Lokasi & kapasitas TPS eksisting,
  37% area belum terlayani (~152,2 m³/hari), dan titik illegal dumping.
- Data Jatimprov / UB: Koordinat TPA Supit Urang (-7.983843, 112.581073).
"""

from __future__ import annotations
import math
import random
from datetime import datetime, timedelta, timezone

WIB = timezone(timedelta(hours=7))

# Depot / TPA Supit Urang (Kel. Mulyorejo, Kec. Sukun, Kota Malang)
DEPOT_TPA = {
    "id": "TPA-SUPIT-URANG",
    "name": "TPA Supit Urang",
    "kelurahan": "Mulyorejo (Kec. Sukun)",
    "lat": -7.983843,
    "lng": 112.581073,
    "source": "Riil (Jatimprov / UB)",
}

# Bounding box pendekatan wilayah Kecamatan Kedungkandang untuk validasi laporan warga (Risiko #9)
KEDUNGKANDANG_BOUNDS = {
    "min_lat": -8.055,
    "max_lat": -7.955,
    "min_lng": 112.625,
    "max_lng": 112.695,
}

# Referensi statistik resmi (Satu Data Kota Malang 2024 & BPS 2026)
CITY_REFERENCE = {
    "kota": "Kota Malang",
    "kecamatan_pilot": "Kedungkandang",
    "timbulan_kota_ton_hari": 731.29,
    "timbulan_kedungkandang_ton_hari": 164.01,
    "timbulan_klojen_ton_hari": 116.39,
    "timbulan_per_jiwa_kg_hari": 0.75,
    "penduduk_kota_2025": 891859,
    "penduduk_kedungkandang_2025": 219147,
    "kepadatan_kedungkandang": 5499,
    "total_tps_kota": "74–78",
    "total_armada_kota": "43–49",
    "defisit_bbm_miliar": "4–6",
    "sumber": "Satu Data Kota Malang (2024), BPS Kota Malang (2026 & Sensus Penduduk), PURE UB (2020)",
}

# Data resmi BPS (Sensus Penduduk) jumlah penduduk per 12 kelurahan di Kecamatan Kedungkandang
# Dipakai pada agregasi Satu Data untuk menghitung estimasi timbulan harian per kelurahan
KELURAHAN_BPS_POPULATION: dict[str, int] = {
    "Kotalama": 29760,
    "Sawojajar": 25915,
    "Madyopuro": 23181,
    "Bumiayu": 20555,
    "Lesanpuro": 20151,
    "Mergosono": 17839,
    "Buring": 16399,
    "Cemorokandang": 14479,
    "Arjowinangun": 12849,
    "Kedungkandang": 11923,
    "Wonokoyo": 7464,
    "Tlogowaru": 6913,
}

# 20 TPS Pilot Kecamatan Kedungkandang
# 10 TPS eksisting riil/literatur + 10 titik perluasan prioritas kelurahan (rekomendasi PURE UB 2020)
TPS_MASTER = [
    {
        "id": "TPS-KD01",
        "dev_eui": "70B3D57ED0060101",
        "name": "TPS Arjowinangun",
        "kelurahan": "Arjowinangun",
        "address": "Jl. Raya Arjowinangun, Kec. Kedungkandang",
        "lat": -8.03615,
        "lng": 112.64238,
        "capacity_m3": 18.0,
        "bin_height_cm": 190.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Riil/Literatur (Studi GIS Malang & Mongabay 2024)",
        "init_fill": 89.0,
        "init_battery": 84.0,
        "fill_rate_per_hr": 4.2,
        "init_mode": "normal",
    },
    {
        "id": "TPS-KD02",
        "dev_eui": "70B3D57ED0060102",
        "name": "TPS Bayangan Muharto",
        "kelurahan": "Kotalama",
        "address": "Jl. Muharto, Kel. Kotalama, Kec. Kedungkandang",
        "lat": -7.99072,
        "lng": 112.64092,
        "capacity_m3": 10.5,
        "bin_height_cm": 175.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Riil/Literatur (Studi GIS & PURE UB 2020 — kap. 10,5 m³)",
        "init_fill": 93.0,
        "init_battery": 78.0,
        "fill_rate_per_hr": 4.8,
        "init_mode": "normal",
    },
    {
        "id": "TPS-KD03",
        "dev_eui": "70B3D57ED0060103",
        "name": "TPS Velodrome Madyopuro",
        "kelurahan": "Madyopuro",
        "address": "Kawasan Velodrome / Sawojajar, Kel. Madyopuro",
        "lat": -7.97375,
        "lng": 112.67056,
        "capacity_m3": 24.0,
        "bin_height_cm": 200.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Riil/Literatur (Studi GIS Malang)",
        "init_fill": 74.0,
        "init_battery": 91.0,
        "fill_rate_per_hr": 3.4,
        "init_mode": "normal",
    },
    {
        "id": "TPS-KD04",
        "dev_eui": "70B3D57ED0060104",
        "name": "TPS Danau Bratan",
        "kelurahan": "Sawojajar",
        "address": "Jl. Danau Bratan, Kel. Sawojajar",
        "lat": -7.97408,
        "lng": 112.66142,
        "capacity_m3": 28.0,
        "bin_height_cm": 200.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Riil/Literatur (Studi GIS Malang)",
        "init_fill": 84.0,
        "init_battery": 88.0,
        "fill_rate_per_hr": 3.8,
        "init_mode": "normal",
    },
    {
        "id": "TPS-KD05",
        "dev_eui": "70B3D57ED0060105",
        "name": "TPS Kwangsan Sawojajar",
        "kelurahan": "Sawojajar",
        "address": "Kawasan Kwangsan, Kel. Sawojajar",
        "lat": -7.96642,
        "lng": 112.66042,
        "capacity_m3": 32.0,
        "bin_height_cm": 200.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Riil/Literatur (Studi GIS Malang — zona kap. 132–144 m³/hr)",
        "init_fill": 65.0,
        "init_battery": 93.0,
        "fill_rate_per_hr": 3.1,
        "init_mode": "normal",
    },
    {
        "id": "TPS-KD06",
        "dev_eui": "70B3D57ED0060106",
        "name": "TPS 3R Bangkit Buring",
        "kelurahan": "Buring",
        "address": "Jl. Mayjen Sungkono / Kel. Buring",
        "lat": -8.01020,
        "lng": 112.65120,
        "capacity_m3": 16.0,
        "bin_height_cm": 185.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Riil/Literatur (DLH & PURE UB 2020)",
        "init_fill": 82.0,
        "init_battery": 81.0,
        "fill_rate_per_hr": 3.7,
        "init_mode": "normal",
    },
    {
        "id": "TPS-KD07",
        "dev_eui": "70B3D57ED0060107",
        "name": "TPS Kedungkandang Pusat",
        "kelurahan": "Kedungkandang",
        "address": "Jl. Ki Ageng Gribig, Kel. Kedungkandang",
        "lat": -7.99680,
        "lng": 112.65360,
        "capacity_m3": 20.0,
        "bin_height_cm": 190.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Riil/Literatur (PURE UB 2020)",
        "init_fill": 56.0,
        "init_battery": 89.0,
        "fill_rate_per_hr": 2.9,
        "init_mode": "normal",
    },
    {
        "id": "TPS-KD08",
        "dev_eui": "70B3D57ED0060108",
        "name": "TPS Dirgantara",
        "kelurahan": "Lesanpuro",
        "address": "Jl. Dirgantara, Kel. Lesanpuro",
        "lat": -7.98620,
        "lng": 112.66280,
        "capacity_m3": 18.0,
        "bin_height_cm": 185.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Riil/Literatur (PURE UB 2020)",
        "init_fill": 77.0,
        "init_battery": 76.0,
        "fill_rate_per_hr": 3.5,
        "init_mode": "normal",
    },
    {
        "id": "TPS-KD09",
        "dev_eui": "70B3D57ED0060109",
        "name": "TPS Cemorokandang",
        "kelurahan": "Cemorokandang",
        "address": "Jl. Raya Cemorokandang, Kel. Cemorokandang",
        "lat": -7.97650,
        "lng": 112.67890,
        "capacity_m3": 16.0,
        "bin_height_cm": 180.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Riil/Literatur (PURE UB 2020)",
        "init_fill": 44.0,
        "init_battery": 95.0,
        "fill_rate_per_hr": 2.4,
        "init_mode": "normal",
    },
    {
        "id": "TPS-KD10",
        "dev_eui": "70B3D57ED0060110",
        "name": "TPS Pasar Sawojajar II",
        "kelurahan": "Madyopuro",
        "address": "Jl. Danau Jonge, Kel. Madyopuro",
        "lat": -7.96980,
        "lng": 112.66720,
        "capacity_m3": 22.0,
        "bin_height_cm": 195.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Riil/Literatur (Studi GIS Malang)",
        "init_fill": 86.0,
        "init_battery": 86.0,
        "fill_rate_per_hr": 4.0,
        "init_mode": "normal",
    },
    # 10 titik ekspansi pilot di kelurahan prioritas (rekomendasi PURE UB 2020)
    {
        "id": "TPS-KD11",
        "dev_eui": "70B3D57ED0060111",
        "name": "TPS Bumiayu Utara",
        "kelurahan": "Bumiayu",
        "address": "Jl. Kyai Parseh Jaya, Kel. Bumiayu",
        "lat": -8.02180,
        "lng": 112.63950,
        "capacity_m3": 14.0,
        "bin_height_cm": 180.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Titik Ekspansi Pilot (Rekomendasi PURE UB 2020)",
        "init_fill": 85.0,
        "init_battery": 82.0,
        "fill_rate_per_hr": 3.9,
        "init_mode": "normal",
    },
    {
        "id": "TPS-KD12",
        "dev_eui": "70B3D57ED0060112",
        "name": "TPS Mergosono Timur",
        "kelurahan": "Mergosono",
        "address": "Jl. Kolonel Sugiono, Kel. Mergosono",
        "lat": -8.00210,
        "lng": 112.63680,
        "capacity_m3": 12.0,
        "bin_height_cm": 175.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Titik Ekspansi Pilot (Rekomendasi PURE UB 2020)",
        "init_fill": 78.0,
        "init_battery": 74.0,
        "fill_rate_per_hr": 3.6,
        "init_mode": "normal",
    },
    {
        "id": "TPS-KD13",
        "dev_eui": "70B3D57ED0060113",
        "name": "TPS Lesanpuro Selatan",
        "kelurahan": "Lesanpuro",
        "address": "Jl. Raya Lesanpuro, Kel. Lesanpuro",
        "lat": -7.99240,
        "lng": 112.66750,
        "capacity_m3": 15.0,
        "bin_height_cm": 180.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Titik Ekspansi Pilot (Area rawan PURE UB 2020)",
        "init_fill": 51.0,
        "init_battery": 90.0,
        "fill_rate_per_hr": 2.6,
        "init_mode": "normal",
    },
    {
        "id": "TPS-KD14",
        "dev_eui": "70B3D57ED0060114",
        "name": "TPS Wonokoyo",
        "kelurahan": "Wonokoyo",
        "address": "Jl. Raya Wonokoyo, Kel. Wonokoyo",
        "lat": -8.02850,
        "lng": 112.65820,
        "capacity_m3": 12.0,
        "bin_height_cm": 175.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Titik Ekspansi Pilot (Area rawan PURE UB 2020)",
        "init_fill": 61.0,
        "init_battery": 45.0,
        "fill_rate_per_hr": 2.5,
        "init_mode": "offline",  # Simulasi node offline >3 jam
    },
    {
        "id": "TPS-KD15",
        "dev_eui": "70B3D57ED0060115",
        "name": "TPS Tlogowaru",
        "kelurahan": "Tlogowaru",
        "address": "Jl. Raya Tlogowaru, Kel. Tlogowaru",
        "lat": -8.03980,
        "lng": 112.65610,
        "capacity_m3": 14.0,
        "bin_height_cm": 180.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Titik Ekspansi Pilot (Kelurahan selatan Kedungkandang)",
        "init_fill": 39.0,
        "init_battery": 92.0,
        "fill_rate_per_hr": 2.2,
        "init_mode": "normal",
    },
    {
        "id": "TPS-KD16",
        "dev_eui": "70B3D57ED0060116",
        "name": "TPS Kotalama Selatan",
        "kelurahan": "Kotalama",
        "address": "Jl. Kebalen Wetan, Kel. Kotalama",
        "lat": -7.99590,
        "lng": 112.64380,
        "capacity_m3": 12.0,
        "bin_height_cm": 175.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Titik Ekspansi Pilot (6 RW belum optimal, PURE UB 2020)",
        "init_fill": 69.0,
        "init_battery": 80.0,
        "fill_rate_per_hr": 3.3,
        "init_mode": "normal",
    },
    {
        "id": "TPS-KD17",
        "dev_eui": "70B3D57ED0060117",
        "name": "TPS Buring Barat",
        "kelurahan": "Buring",
        "address": "Jl. Baran Buring, Kel. Buring",
        "lat": -8.01540,
        "lng": 112.64490,
        "capacity_m3": 14.0,
        "bin_height_cm": 180.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Titik Ekspansi Pilot (3 RW belum optimal, PURE UB 2020)",
        "init_fill": 33.0,
        "init_battery": 87.0,
        "fill_rate_per_hr": 2.1,
        "init_mode": "normal",
    },
    {
        "id": "TPS-KD18",
        "dev_eui": "70B3D57ED0060118",
        "name": "TPS Cemorokandang Barat",
        "kelurahan": "Cemorokandang",
        "address": "Jl. Simpang Cemorokandang, Kel. Cemorokandang",
        "lat": -7.98180,
        "lng": 112.67120,
        "capacity_m3": 15.0,
        "bin_height_cm": 180.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Titik Ekspansi Pilot (4 RW belum optimal, PURE UB 2020)",
        "init_fill": 54.0,
        "init_battery": 79.0,
        "fill_rate_per_hr": 2.7,
        "init_mode": "anomaly",  # Simulasi anomali blind zone <25 cm
    },
    {
        "id": "TPS-KD19",
        "dev_eui": "70B3D57ED0060119",
        "name": "TPS Arjowinangun Timur",
        "kelurahan": "Arjowinangun",
        "address": "Jl. Babatan Arjowinangun, Kel. Arjowinangun",
        "lat": -8.03290,
        "lng": 112.64980,
        "capacity_m3": 16.0,
        "bin_height_cm": 185.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Titik Ekspansi Pilot (4 RW belum optimal, PURE UB 2020)",
        "init_fill": 63.0,
        "init_battery": 17.0,  # Simulasi baterai kritis <20%
        "fill_rate_per_hr": 3.0,
        "init_mode": "low_battery",
    },
    {
        "id": "TPS-KD20",
        "dev_eui": "70B3D57ED0060120",
        "name": "TPS Madyopuro Selatan",
        "kelurahan": "Madyopuro",
        "address": "Jl. Ki Ageng Gribig Utara, Kel. Madyopuro",
        "lat": -7.98340,
        "lng": 112.66890,
        "capacity_m3": 16.0,
        "bin_height_cm": 185.0,
        "sensor_offset_cm": 25.0,
        "data_origin": "Titik Ekspansi Pilot (3 RW belum optimal, PURE UB 2020)",
        "init_fill": 48.0,
        "init_battery": 85.0,
        "fill_rate_per_hr": 2.8,
        "init_mode": "normal",
    },
]

# Armada truk simulasi untuk wilayah pilot Kedungkandang (bagian dari 43-49 truk DLH)
FLEET_DEFAULT = [
    {"id": "TRUK-KD-01", "plate": "N 8142 AP", "driver_code": "PTG-01", "capacity_m3": 45.0, "type": "Arm-Roll / Dump 45 m³"},
    {"id": "TRUK-KD-02", "plate": "N 8147 AP", "driver_code": "PTG-02", "capacity_m3": 45.0, "type": "Arm-Roll / Dump 45 m³"},
    {"id": "TRUK-KD-03", "plate": "N 8153 AP", "driver_code": "PTG-03", "capacity_m3": 45.0, "type": "Arm-Roll / Dump 45 m³"},
    {"id": "TRUK-KD-04", "plate": "N 8161 AP", "driver_code": "PTG-04", "capacity_m3": 45.0, "type": "Arm-Roll / Dump 45 m³"},
]


def fill_to_distance_cm(fill_pct: float, bin_height_cm: float, offset_cm: float = 25.0) -> float:
    """Konversi persentase keterisian (0-100%) menjadi jarak pembacaan ultrasonik JSN-SR04T (cm)."""
    usable_depth = max(bin_height_cm - offset_cm, 50.0)
    clamped = max(0.0, min(100.0, fill_pct))
    distance = offset_cm + usable_depth * (1.0 - clamped / 100.0)
    return round(distance, 1)


def distance_to_fill_pct(distance_cm: float, bin_height_cm: float, offset_cm: float = 25.0) -> float:
    """Konversi jarak pembacaan sensor JSN-SR04T (cm) menjadi persentase keterisian (0-100%)."""
    usable_depth = max(bin_height_cm - offset_cm, 50.0)
    raw = (1.0 - (distance_cm - offset_cm) / usable_depth) * 100.0
    return round(max(0.0, min(100.0, raw)), 1)


def generate_7day_history(now: datetime) -> list[dict]:
    """
    Membangkitkan telemetri historis 7 hari terakhir (interval 1 jam = 168 titik per TPS)
    dengan pola diurnal realistis Malang (puncak pagi 06-09 & sore 16-19, pengangkutan terjadwal,
    suhu Malang 22-31°C, serta pengisian baterai panel surya siang hari).
    """
    rng = random.Random(20261202)
    rows: list[dict] = []

    for tps in TPS_MASTER:
        bin_h = tps["bin_height_cm"]
        offset = tps["sensor_offset_cm"]
        fill = rng.uniform(18.0, 42.0)
        battery = min(98.0, tps["init_battery"] + rng.uniform(2.0, 8.0))
        rate = tps["fill_rate_per_hr"]

        # 7 hari x 24 jam, mundur dari (now - 1 jam)
        hours_total = 7 * 24
        for h_ago in range(hours_total, 0, -1):
            ts = now - timedelta(hours=h_ago)
            # Untuk node offline, hentikan kirim pada 4 jam terakhir
            if tps["init_mode"] == "offline" and h_ago <= 4:
                continue

            hour_local = ts.astimezone(WIB).hour
            # Faktor diurnal (pagi 06-09 & sore 16-19 lebih tinggi; dini hari rendah)
            if 6 <= hour_local <= 9:
                diurnal = 1.65
            elif 16 <= hour_local <= 19:
                diurnal = 1.45
            elif 10 <= hour_local <= 15:
                diurnal = 0.85
            else:
                diurnal = 0.25

            # Simulasi ritase pengangkutan harian di jam 09:00 jika sudah >72%
            if hour_local == 9 and fill >= 72.0 and h_ago > 12:
                fill = rng.uniform(8.0, 16.0)
            else:
                fill = min(98.0, fill + rate * diurnal * rng.uniform(0.75, 1.25))

            # Suhu Malang: dingin dini hari (~22°C), hangat siang (~30°C)
            temp_c = round(25.8 + 4.0 * math.sin((hour_local - 8) * math.pi / 12.0) + rng.uniform(-0.6, 0.6), 1)

            # Baterai: sedikit naik saat matahari terik (10-15), turun tipis malam hari
            if 10 <= hour_local <= 15 and tps["init_mode"] != "low_battery":
                battery = min(99.0, battery + rng.uniform(0.2, 0.6))
            else:
                drain = 0.45 if tps["init_mode"] == "low_battery" else 0.12
                battery = max(12.0, battery - drain)

            # Pada titik terakhir (h_ago == 1), paskan ke kondisi awal skenario demo
            is_anomaly = 0
            anomaly_reason = None
            if h_ago == 1:
                fill = tps["init_fill"]
                battery = tps["init_battery"]
                if tps["init_mode"] == "anomaly":
                    dist_cm = 18.4  # Di bawah blind zone JSN-SR04T (<25 cm)
                    is_anomaly = 1
                    anomaly_reason = "Pembacaan di zona buta sensor (<25 cm)"
                else:
                    dist_cm = fill_to_distance_cm(fill, bin_h, offset)
            else:
                dist_cm = fill_to_distance_cm(fill, bin_h, offset)

            rssi = rng.randint(-108, -82)
            snr = round(rng.uniform(2.5, 9.5), 1)
            rows.append(
                {
                    "tps_id": tps["id"],
                    "recorded_at": ts.isoformat(),
                    "distance_cm": dist_cm,
                    "fill_pct": round(fill, 1),
                    "temp_c": temp_c,
                    "battery_pct": round(battery, 1),
                    "rssi_dbm": rssi,
                    "snr_db": snr,
                    "is_anomaly": is_anomaly,
                    "anomaly_reason": anomaly_reason,
                    "source": "simulator_seed",
                }
            )

    return rows


# Contoh awal laporan warga mengacu titik illegal dumping studi PURE UB (2020)
INITIAL_CITIZEN_REPORTS = [
    {
        "ticket_no": "TKT-2026-0001",
        "kelurahan": "Lesanpuro",
        "lat": -7.98910,
        "lng": 112.66520,
        "category": "Sampah Liar (Illegal Dumping)",
        "description": "Tumpukan sampah rumah tangga di pinggir saluran irigasi Jl. Lesanpuro Gg. IV belum terangkut 2 hari.",
        "contact_masked": "0812-****-8910",
        "has_consent": 1,
        "status": "Menunggu Verifikasi",
        "admin_note": None,
        "hours_ago": 3,
    },
    {
        "ticket_no": "TKT-2026-0002",
        "kelurahan": "Arjowinangun",
        "lat": -8.03640,
        "lng": 112.64265,
        "category": "TPS Meluber",
        "description": "Bak TPS Arjowinangun sudah penuh dan mulai meluber ke bahu jalan dekat pintu masuk.",
        "contact_masked": None,
        "has_consent": 1,
        "status": "Diverifikasi & Dijadwalkan",
        "admin_note": "Terkonfirmasi oleh sensor TPS-KD01 (89%), masuk prioritas ritase pagi.",
        "hours_ago": 5,
    },
    {
        "ticket_no": "TKT-2026-0003",
        "kelurahan": "Bumiayu",
        "lat": -8.02320,
        "lng": 112.64110,
        "category": "Sampah Liar (Illegal Dumping)",
        "description": "Tumpukan karung sampah di lahan kosong perbatasan Bumiayu–Mergosono menimbulkan bau menyengat.",
        "contact_masked": "0857-****-3321",
        "has_consent": 1,
        "status": "Selesai Ditangani",
        "admin_note": "Sudah dibersihkan tim Pasukan Kuning sektor selatan.",
        "hours_ago": 26,
    },
]
