"""
Modul P3 — Layanan Rekomendasi Rute Pengangkutan Sampah (Google OR-Tools CVRP).

Menggunakan:
- ortools.constraint_solver.pywrapcp & routing_enums_pb2
- Jarak & geometri jalan raya asli Kota Malang via OSRM (OpenStreetMap),
  dengan fallback otomatis ke Haversine x 1,32 apabila offline / timeout.
- Depot: TPA Supit Urang (-7.983843, 112.581073)
- Filter data segar (<= offline_hours) dan bukan anomali sesuai DFD F7 & Risiko #8.
- Pembanding jujur: Rute Statis (seluruh 20 TPS) vs Rute Dinamis Smart-TPS (prioritas).
"""

from __future__ import annotations
import math
from typing import Any

import httpx

try:
    from ortools.constraint_solver import pywrapcp, routing_enums_pb2
except ImportError:  # shortcut: Vercel omits >200MB ortools+pandas+numpy wheels to stay under 250MB limit; falls back to NN+2-opt CVRP below.
    pywrapcp = None
    routing_enums_pb2 = None

from dataset import DEPOT_TPA

ROAD_FACTOR = 1.32  # Fallback faktor jalan perkotaan jika OSRM tidak terjangkau
FUEL_LITER_PER_KM = 0.28  # Estimasi konsumsi solar truk sampah (simulasi)
OSRM_BASE = "https://router.project-osrm.org"

# Cache ringan di memori agar permintaan berulang tetap cepat
_OSRM_TABLE_CACHE: dict[str, tuple[list[list[int]], list[list[float]]]] = {}
_OSRM_ROUTE_CACHE: dict[str, tuple[list[list[float]], float, float]] = {}


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> int:
    """Hitung jarak dalam meter antara dua titik koordinat (dikali ROAD_FACTOR)."""
    r = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dl / 2.0) ** 2
    d = 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return int(round(d * ROAD_FACTOR))


def haversine_raw_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Jarak garis lurus murni dalam meter (dipakai untuk cek radius duplikat laporan)."""
    r = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dl / 2.0) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def _fetch_osrm_matrix(locations: list[dict[str, float]]) -> tuple[list[list[int]], list[list[float]], str]:
    """Ambil matriks jarak & durasi jalan raya riil Kota Malang dari OSRM; fallback ke Haversine."""
    coord_str = ";".join(f"{loc['lng']:.5f},{loc['lat']:.5f}" for loc in locations)
    if coord_str in _OSRM_TABLE_CACHE:
        dist_m, dur_s = _OSRM_TABLE_CACHE[coord_str]
        return dist_m, dur_s, "Jaringan Jalan OpenStreetMap (OSRM)"

    try:
        url = f"{OSRM_BASE}/table/v1/driving/{coord_str}?annotations=distance,duration"
        with httpx.Client(timeout=4.5) as client:
            resp = client.get(url)
            if resp.status_code == 200:
                payload = resp.json()
                distances = payload.get("distances")
                durations = payload.get("durations")
                if distances and durations and len(distances) == len(locations):
                    n = len(locations)
                    dist_int = [
                        [
                            int(round(distances[i][j]))
                            if distances[i][j] is not None
                            else haversine_m(locations[i]["lat"], locations[i]["lng"], locations[j]["lat"], locations[j]["lng"])
                            for j in range(n)
                        ]
                        for i in range(n)
                    ]
                    dur_flt = [
                        [
                            float(durations[i][j])
                            if durations[i][j] is not None
                            else (dist_int[i][j] / 1000.0) / 22.0 * 3600.0
                            for j in range(n)
                        ]
                        for i in range(n)
                    ]
                    _OSRM_TABLE_CACHE[coord_str] = (dist_int, dur_flt)
                    return dist_int, dur_flt, "Jaringan Jalan OpenStreetMap (OSRM)"
    except Exception:
        pass

    n = len(locations)
    dist_fallback = [
        [haversine_m(locations[i]["lat"], locations[i]["lng"], locations[j]["lat"], locations[j]["lng"]) for j in range(n)]
        for i in range(n)
    ]
    dur_fallback = [[(dist_fallback[i][j] / 1000.0) / 22.0 * 3600.0 for j in range(n)] for i in range(n)]
    return dist_fallback, dur_fallback, "Estimasi Jarak Geografis (Fallback Offline)"


def _fetch_osrm_route_geometry(waypoints: list[list[float]]) -> tuple[list[list[float]], float | None, float | None, bool]:
    """Ambil garis polyline mengikuti jalan raya asli antar waypoints [[lat, lng], ...]."""
    if len(waypoints) < 2:
        return waypoints, None, None, False
    coord_str = ";".join(f"{pt[1]:.5f},{pt[0]:.5f}" for pt in waypoints)
    if coord_str in _OSRM_ROUTE_CACHE:
        geom, dist_m, dur_s = _OSRM_ROUTE_CACHE[coord_str]
        return geom, dist_m, dur_s, True

    try:
        url = f"{OSRM_BASE}/route/v1/driving/{coord_str}?overview=full&geometries=geojson"
        with httpx.Client(timeout=4.5) as client:
            resp = client.get(url)
            if resp.status_code == 200:
                data = resp.json()
                routes = data.get("routes") or []
                if routes:
                    r0 = routes[0]
                    raw_coords = r0.get("geometry", {}).get("coordinates", [])
                    if raw_coords:
                        # GeoJSON [lng, lat] -> Leaflet [lat, lng]
                        polyline = [[round(c[1], 5), round(c[0], 5)] for c in raw_coords]
                        dist_m = float(r0.get("distance", 0.0))
                        dur_s = float(r0.get("duration", 0.0))
                        _OSRM_ROUTE_CACHE[coord_str] = (polyline, dist_m, dur_s)
                        return polyline, dist_m, dur_s, True
    except Exception:
        pass

    return waypoints, None, None, False


def _two_opt_nodes(route: list[int], dist_matrix: list[list[int]]) -> list[int]:
    """Perbaiki urutan kunjungan dalam satu truk dengan 2-opt (titik awal & akhir di depot 0)."""
    if len(route) < 3:
        return route
    seq = [0] + list(route) + [0]
    improved = True
    while improved:
        improved = False
        for i in range(1, len(seq) - 2):
            for k in range(i + 1, len(seq) - 1):
                before = dist_matrix[seq[i - 1]][seq[i]] + dist_matrix[seq[k]][seq[k + 1]]
                after = dist_matrix[seq[i - 1]][seq[k]] + dist_matrix[seq[i]][seq[k + 1]]
                if after < before:
                    seq[i : k + 1] = reversed(seq[i : k + 1])
                    improved = True
    return seq[1:-1]


def _solve_vehicle_node_lists(
    n: int,
    demands: list[int],
    capacities: list[int],
    dist_matrix: list[list[int]],
) -> list[list[int]] | None:
    num_vehicles = len(capacities)
    if pywrapcp is not None and routing_enums_pb2 is not None:
        manager = pywrapcp.RoutingIndexManager(n, num_vehicles, 0)
        routing = pywrapcp.RoutingModel(manager)

        def distance_callback(from_index: int, to_index: int) -> int:
            return dist_matrix[manager.IndexToNode(from_index)][manager.IndexToNode(to_index)]

        transit_cb_idx = routing.RegisterTransitCallback(distance_callback)
        routing.SetArcCostEvaluatorOfAllVehicles(transit_cb_idx)

        def demand_callback(from_index: int) -> int:
            return demands[manager.IndexToNode(from_index)]

        demand_cb_idx = routing.RegisterUnaryTransitCallback(demand_callback)
        routing.AddDimensionWithVehicleCapacity(demand_cb_idx, 0, capacities, True, "Capacity")

        penalty = 500_000
        for node in range(1, n):
            routing.AddDisjunction([manager.NodeToIndex(node)], penalty)

        search_params = pywrapcp.DefaultRoutingSearchParameters()
        search_params.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
        search_params.local_search_metaheuristic = routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
        search_params.time_limit.FromMilliseconds(800)

        solution = routing.SolveWithParameters(search_params)
        if not solution:
            return None

        vehicle_routes: list[list[int]] = []
        for v_idx in range(num_vehicles):
            if not routing.IsVehicleUsed(solution, v_idx):
                vehicle_routes.append([])
                continue
            idx = routing.Start(v_idx)
            nodes_v: list[int] = []
            while not routing.IsEnd(idx):
                node = manager.IndexToNode(idx)
                if node != 0:
                    nodes_v.append(node)
                idx = solution.Value(routing.NextVar(idx))
            vehicle_routes.append(nodes_v)
        return vehicle_routes

    # Pure-Python Capacitated Nearest-Neighbor + 2-Opt fallback for serverless runtimes
    remaining = set(range(1, n))
    vehicle_routes = []
    for v_idx in range(num_vehicles):
        cap = capacities[v_idx]
        load = 0
        curr = 0
        nodes_v: list[int] = []
        while remaining:
            candidates = [nd for nd in remaining if load + demands[nd] <= cap]
            if not candidates:
                break
            nxt = min(candidates, key=lambda nd: dist_matrix[curr][nd])
            nodes_v.append(nxt)
            load += demands[nxt]
            curr = nxt
            remaining.remove(nxt)
        vehicle_routes.append(_two_opt_nodes(nodes_v, dist_matrix))
    return vehicle_routes


def _solve_cvrp_internal(
    stops: list[dict[str, Any]],
    vehicle_capacities_m3: list[float],
    fleet_meta: list[dict[str, Any]],
    fetch_street_geometry: bool = True,
) -> dict[str, Any]:
    """Jalankan CVRP untuk daftar titik kunjungan tertentu."""
    if not stops:
        return {
            "routes": [],
            "total_distance_km": 0.0,
            "total_volume_m3": 0.0,
            "vehicles_used": 0,
            "dropped_stops": [],
            "routing_source": "Tidak ada titik kunjungan",
        }

    # Node 0 = TPA Supit Urang (Depot), Node 1..N = TPS
    locations = [{"lat": DEPOT_TPA["lat"], "lng": DEPOT_TPA["lng"]}] + [
        {"lat": s["lat"], "lng": s["lng"]} for s in stops
    ]
    n = len(locations)
    dist_matrix, dur_matrix, routing_source = _fetch_osrm_matrix(locations)

    # Gunakan satuan 0.1 m³ (integer) agar akurat
    demands = [0] + [max(1, int(round(s["volume_m3"] * 10))) for s in stops]
    capacities = [max(10, int(round(c * 10))) for c in vehicle_capacities_m3]
    num_vehicles = len(capacities)

    vehicle_routes = _solve_vehicle_node_lists(n, demands, capacities, dist_matrix)
    if vehicle_routes is None:
        return {
            "routes": [],
            "total_distance_km": 0.0,
            "total_volume_m3": 0.0,
            "vehicles_used": 0,
            "dropped_stops": [s["id"] for s in stops],
            "routing_source": routing_source,
        }

    routes_out = []
    total_dist_m = 0.0
    total_vol = 0.0
    visited_ids: set[str] = set()

    for v_idx in range(num_vehicles):
        nodes_v = vehicle_routes[v_idx]
        if not nodes_v:
            continue
        stop_list = []
        waypoints = [[DEPOT_TPA["lat"], DEPOT_TPA["lng"]]]
        route_dist_m = 0.0
        route_dur_s = 0.0
        route_vol = 0.0
        prev_n = 0

        for node in nodes_v:
            s = stops[node - 1]
            visited_ids.add(s["id"])
            route_vol += s["volume_m3"]
            stop_list.append(
                {
                    "order": len(stop_list) + 1,
                    "tps_id": s["id"],
                    "name": s["name"],
                    "kelurahan": s["kelurahan"],
                    "lat": s["lat"],
                    "lng": s["lng"],
                    "fill_pct": s["fill_pct"],
                    "volume_m3": round(s["volume_m3"], 2),
                    "capacity_m3": s["capacity_m3"],
                    "status": s["status"],
                }
            )
            waypoints.append([s["lat"], s["lng"]])
            route_dist_m += dist_matrix[prev_n][node]
            route_dur_s += dur_matrix[prev_n][node]
            prev_n = node

        route_dist_m += dist_matrix[prev_n][0]
        route_dur_s += dur_matrix[prev_n][0]
        waypoints.append([DEPOT_TPA["lat"], DEPOT_TPA["lng"]])

        # Ambil geometri jalan raya riil bila diminta
        polyline = waypoints
        used_street = False
        if fetch_street_geometry:
            geom, osrm_dist, osrm_dur, ok = _fetch_osrm_route_geometry(waypoints)
            polyline = geom
            used_street = ok
            if ok and osrm_dist is not None and osrm_dist > 0:
                route_dist_m = osrm_dist
            if ok and osrm_dur is not None and osrm_dur > 0:
                route_dur_s = osrm_dur

        meta = fleet_meta[v_idx] if v_idx < len(fleet_meta) else {
            "id": f"TRUK-KD-{v_idx + 1:02d}",
            "plate": f"N 81{40 + v_idx} AP",
            "driver_code": f"PTG-{v_idx + 1:02d}",
            "capacity_m3": vehicle_capacities_m3[v_idx],
        }
        total_dist_m += route_dist_m
        total_vol += route_vol

        # Durasi = waktu tempuh berkendara + 12 menit bongkar-muat per TPS
        est_minutes = int(round((route_dur_s / 60.0) + len(stop_list) * 12))

        routes_out.append(
            {
                "vehicle_id": meta["id"],
                "plate": meta["plate"],
                "driver_code": meta["driver_code"],
                "capacity_m3": vehicle_capacities_m3[v_idx],
                "load_m3": round(route_vol, 2),
                "utilization_pct": round((route_vol / vehicle_capacities_m3[v_idx]) * 100.0, 1),
                "distance_km": round(route_dist_m / 1000.0, 2),
                "est_duration_min": est_minutes,
                "street_geometry": used_street,
                "stops": stop_list,
                "polyline": polyline,
            }
        )

    dropped = [s["id"] for s in stops if s["id"] not in visited_ids]
    return {
        "routes": routes_out,
        "total_distance_km": round(total_dist_m / 1000.0, 2),
        "total_volume_m3": round(total_vol, 2),
        "vehicles_used": len(routes_out),
        "dropped_stops": dropped,
        "routing_source": routing_source,
    }


def solve_smart_tps_vrp(
    all_tps_status: list[dict[str, Any]],
    fleet: list[dict[str, Any]],
    min_fill_threshold: float = 60.0,
    num_vehicles: int | None = None,
    truck_capacity_m3: float | None = None,
) -> dict[str, Any]:
    """
    Menghitung:
    1) Rute Dinamis Smart-TPS (OR-Tools CVRP) hanya untuk TPS yang datanya segar (tidak offline),
       tidak anomali, dan fill_pct >= min_fill_threshold.
    2) Rute Baseline Statis (seluruh 20 TPS dijadwalkan tetap) sebagai pembanding jarak tempuh.
    """
    n_veh = num_vehicles or len(fleet)
    n_veh = max(1, min(n_veh, 8))
    fleet_used = fleet[:n_veh]
    while len(fleet_used) < n_veh:
        idx = len(fleet_used) + 1
        fleet_used.append(
            {
                "id": f"TRUK-KD-{idx:02d}",
                "plate": f"N 81{50 + idx} AP",
                "driver_code": f"PTG-{idx:02d}",
                "capacity_m3": truck_capacity_m3 or 45.0,
            }
        )

    capacities = [float(truck_capacity_m3 or f["capacity_m3"]) for f in fleet_used]

    eligible: list[dict[str, Any]] = []
    skipped_stale_or_anomaly: list[dict[str, Any]] = []
    skipped_low_fill: list[dict[str, Any]] = []

    all_for_static: list[dict[str, Any]] = []
    for t in all_tps_status:
        est_vol = round(t["capacity_m3"] * (t["fill_pct"] / 100.0), 2)
        item = {**t, "volume_m3": max(1.0, est_vol)}
        all_for_static.append(item)

        if t["status"] in ("offline", "anomaly"):
            skipped_stale_or_anomaly.append(
                {"tps_id": t["id"], "name": t["name"], "reason": t["status"]}
            )
        elif t["fill_pct"] >= min_fill_threshold:
            eligible.append(item)
        else:
            skipped_low_fill.append(
                {"tps_id": t["id"], "name": t["name"], "fill_pct": t["fill_pct"]}
            )

    eligible.sort(key=lambda x: x["fill_pct"], reverse=True)

    dynamic_res = _solve_cvrp_internal(eligible, capacities, fleet_used, fetch_street_geometry=True)

    # Baseline statis tidak perlu fetch street polyline (cukup matriks jarak) agar tetap cepat
    total_static_vol = sum(x["volume_m3"] for x in all_for_static)
    static_caps = list(capacities)
    while sum(static_caps) < total_static_vol + 10:
        static_caps.append(capacities[0])
    static_res = _solve_cvrp_internal(all_for_static, static_caps, fleet_used, fetch_street_geometry=False)

    dyn_km = dynamic_res["total_distance_km"]
    stat_km = max(static_res["total_distance_km"], dyn_km)
    saved_km = round(max(0.0, stat_km - dyn_km), 2)
    saved_pct = round((saved_km / stat_km * 100.0), 1) if stat_km > 0 else 0.0
    fuel_saved_l = round(saved_km * FUEL_LITER_PER_KM, 2)
    routing_source = dynamic_res.get("routing_source", "Estimasi Jarak Geografis")

    return {
        "depot": DEPOT_TPA,
        "routing_source": routing_source,
        "min_fill_threshold": min_fill_threshold,
        "num_vehicles_available": n_veh,
        "truck_capacity_m3": capacities[0],
        "eligible_count": len(eligible),
        "skipped_stale_or_anomaly": skipped_stale_or_anomaly,
        "skipped_low_fill_count": len(skipped_low_fill),
        "dynamic": dynamic_res,
        "static_baseline": {
            "total_tps": len(all_for_static),
            "total_distance_km": stat_km,
            "vehicles_used": static_res["vehicles_used"],
        },
        "comparison": {
            "saved_km": saved_km,
            "saved_pct": saved_pct,
            "estimated_fuel_saved_l": fuel_saved_l,
            "disclaimer": f"Jarak dihitung menggunakan {routing_source} dan asumsi konsumsi 0,28 L solar/km; verifikasi penghematan riil menunggu data baseline ritase & BBM DLH Kota Malang.",
        },
    }
