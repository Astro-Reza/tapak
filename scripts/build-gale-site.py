"""Builds the Gale crater site (Vera Rubin Ridge, 2 x 2 km) into public/data/sites/gale.

    python scripts/build-gale-site.py <MSL_waypoints.json> <REMS daily csv>

Terrain: USGS MSL Gale merged HiRISE DEM mosaic, 1 m (v3), and orthophoto mosaic, 25 cm (v3), read by HTTP range
requests from https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/ . Both are uncompressed ISIS cubes in
equirectangular projection (centre latitude 0), so a window is a byte range per row.
Stops: Curiosity waypoints from NASA/JPL MMGIS (https://mars.nasa.gov/mmgis-maps/MSL/Layers/json/MSL_waypoints.json).
Weather: REMS daily extremes (CAB/NASA REMS archive, Kaggle mirror) shaped into 24 hours with the Jezero MEDA
diurnal curve. That hourly shape is modelled, not measured at Gale.

Writes app/app.json + app/grid.bin (4 m planning grid: elev, slope, sky view, roughness), terrain/terrain.glb
(textured mesh), terrain/ortho.jpg, layers/hires.json + hires-slope.png + hires-shade.jpg (1 m), weather.json.
Needs numpy and Pillow.
"""
import concurrent.futures as cf
import csv
import io
import json
import math
import struct
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

S3 = "https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/"
DEM = dict(url=S3 + "MSL_Gale_DEM_Mosaic_1m_v3.tif", start=919903, samples=32980, ulx=8127993.49278602377,
           uly=-244781.075189438008, res=1.0, dtype="<f4")
ORTHO = dict(url=S3 + "MSL_Gale_Orthophoto_Mosaic_25cm_v3.tif", start=4480837, samples=180000, ulx=8126248.0,
             uly=-241164.0, res=0.25, dtype="u1")
R_MARS = 3396190.0
E0, N0 = 8142740.0, -280040.0
HALF = 1000
CELL = 4
STOP_IDS = ["64_0", "65_0", "66_0", "67_216", "68_772", "69_1384", "70_1554", "72_2272"]

root = Path(__file__).resolve().parent.parent
dest = root / "public/data/sites/gale"
meda = json.loads((root / "public/data/meda_weather.json").read_text())


def fetch(url, off, n):
    req = urllib.request.Request(url, headers={"Range": f"bytes={off}-{off + n - 1}"})
    for _ in range(4):
        try:
            b = urllib.request.urlopen(req, timeout=120).read()
            if len(b) == n:
                return b
        except OSError:
            pass
    sys.exit(f"range read failed: {url} {off}+{n}")


def window(src, step):
    s0 = round((E0 - HALF - src["ulx"]) / src["res"])
    l0 = round((src["uly"] - (N0 + HALF)) / src["res"])
    n = round(2 * HALF / src["res"])
    size = np.dtype(src["dtype"]).itemsize
    rows = range(0, n, step)

    def row(i):
        off = src["start"] + ((l0 + i) * src["samples"] + s0) * size
        return np.frombuffer(fetch(src["url"], off, n * size), src["dtype"])

    with cf.ThreadPoolExecutor(24) as ex:
        return np.stack(list(ex.map(row, rows)))


def slope_deg(elev, dx, dy):
    gy, gx = np.gradient(elev.astype(np.float64), dy, dx)
    return np.degrees(np.arctan(np.hypot(gx, gy)))


def sky_view(elev, dx, dy, dirs=16, reach=250):
    rows, cols = elev.shape
    big = np.pad(elev, reach, mode="edge")
    acc = np.zeros_like(elev, dtype=np.float64)
    for k in range(dirs):
        a = 2 * math.pi * k / dirs
        best = np.zeros_like(acc)
        for s in range(1, reach + 1):
            di, dj = round(-math.cos(a) * s), round(math.sin(a) * s)
            if abs(di) > reach or abs(dj) > reach:
                break
            other = big[reach + di:reach + di + rows, reach + dj:reach + dj + cols]
            dist = math.hypot(di * dy, dj * dx)
            best = np.maximum(best, (other - elev) / dist)
        acc += np.cos(np.arctan(best)) ** 2
    return acc / dirs


def lonlat(e, n):
    return math.degrees(e / R_MARS), math.degrees(n / R_MARS)


def glb(elev4, ortho_jpg, size_x, size_z, step=10):
    n = 2 * HALF // step + 1
    xs = np.linspace(-size_x / 2, size_x / 2, n)
    zs = np.linspace(-size_z / 2, size_z / 2, n)
    rows, cols = elev4.shape
    ri = np.clip(((zs + size_z / 2) / size_z * rows).astype(int), 0, rows - 1)
    ci = np.clip(((xs + size_x / 2) / size_x * cols).astype(int), 0, cols - 1)
    h = elev4[np.ix_(ri, ci)]
    X, Z = np.meshgrid(xs, zs)
    pos = np.stack([X, h, Z], -1).reshape(-1, 3).astype("<f4")
    uv = np.stack([(X + size_x / 2) / size_x, (Z + size_z / 2) / size_z], -1).reshape(-1, 2).astype("<f4")
    i = np.arange(n * n).reshape(n, n)
    a, b, c, d = i[:-1, :-1], i[:-1, 1:], i[1:, :-1], i[1:, 1:]
    idx = np.stack([a, c, b, b, c, d], -1).reshape(-1).astype("<u2")
    parts, views, off = [], [], 0
    for blob, target in [(ortho_jpg, None), (idx.tobytes(), 34963), (pos.tobytes(), 34962), (uv.tobytes(), 34962)]:
        pad = (-len(blob)) % 4
        views.append({"buffer": 0, "byteOffset": off, "byteLength": len(blob), **({"target": target} if target else {})})
        parts.append(blob + b"\0" * pad)
        off += len(blob) + pad
    gltf = {
        "asset": {"version": "2.0", "generator": "marswalk build-gale-site.py"},
        "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"name": "terrain", "mesh": 0}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 1, "TEXCOORD_0": 2}, "indices": 0, "material": 0}]}],
        "materials": [{"pbrMetallicRoughness": {"metallicFactor": 0, "baseColorTexture": {"index": 0}}}],
        "textures": [{"source": 0, "sampler": 0}],
        "samplers": [{"magFilter": 9729, "minFilter": 9987}],
        "images": [{"mimeType": "image/jpeg", "bufferView": 0}],
        "accessors": [
            {"bufferView": 1, "componentType": 5123, "count": int(idx.size), "type": "SCALAR"},
            {"bufferView": 2, "componentType": 5126, "count": int(len(pos)), "type": "VEC3",
             "min": pos.min(0).tolist(), "max": pos.max(0).tolist()},
            {"bufferView": 3, "componentType": 5126, "count": int(len(uv)), "type": "VEC2"},
        ],
        "bufferViews": views, "buffers": [{"byteLength": off}],
    }
    js = json.dumps(gltf, separators=(",", ":")).encode()
    js += b" " * ((-len(js)) % 4)
    body = b"".join(parts)
    total = 12 + 8 + len(js) + 8 + len(body)
    return (struct.pack("<III", 0x46546C67, 2, total) + struct.pack("<II", len(js), 0x4E4F534A) + js
            + struct.pack("<II", len(body), 0x004E4942) + body)


def weather(rems_csv, sols):
    days = {}
    with open(rems_csv, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            sol = int(r["sol_number"].split()[1])
            if sol in sols:
                days[sol] = {k: float(r[c]) for k, c in [("air_min", "min_air_temp(°C)"), ("air_max", "max_air_temp(°C)"),
                                                           ("g_min", "min_ground_temp(°C)"), ("g_max", "max_ground_temp(°C)"),
                                                           ("p", "mean_pressure(Pa)")]}
    hourly_meda = meda["hourly"]

    def shape(key):
        v = np.array([h[key]["median"] for h in hourly_meda])
        return (v - v.min()) / (v.max() - v.min())

    air, ground = shape("air_K"), shape("ground_K")
    pm = np.array([h["pressure_Pa"]["median"] for h in hourly_meda])
    pr = pm / pm.mean()
    per_sol = {}
    for sol, d in sorted(days.items()):
        per_sol[str(sol)] = {str(h): {
            "air_K": round(d["air_min"] + 273.15 + (d["air_max"] - d["air_min"]) * air[h], 2),
            "ground_K": round(d["g_min"] + 273.15 + (d["g_max"] - d["g_min"]) * ground[h], 2),
            "pressure_Pa": round(d["p"] * pr[h], 2)} for h in range(24)}
    hourly = []
    for h in range(24):
        row = {"lmst_hour": h}
        for k in ["air_K", "ground_K", "pressure_Pa"]:
            v = np.array([per_sol[s][str(h)][k] for s in per_sol])
            row[k] = {"median": round(float(np.median(v)), 2), "min": round(float(v.min()), 2),
                      "max": round(float(v.max()), 2), "n_sols": int(len(v))}
        hourly.append(row)
    return {
        "source": "Curiosity REMS daily extremes (CAB/NASA REMS archive, via the Kaggle mirror), spread over 24 h with "
                  "the Perseverance MEDA diurnal shape (modelled hourly curve)",
        "credit": "NASA/JPL-Caltech/CAB(CSIC-INTA)",
        "sols": sorted(int(s) for s in per_sol),
        "hourly": hourly,
        "per_sol": per_sol,
    }


def main():
    if len(sys.argv) < 3:
        sys.exit("usage: python scripts/build-gale-site.py <MSL_waypoints.json> <REMS daily csv>")
    wps = [f["properties"] for f in json.loads(Path(sys.argv[1]).read_text())["features"]]
    lon0, lat0 = lonlat(E0, N0)
    kx = math.cos(math.radians(lat0))

    dem = window(DEM, 1).astype(np.float64)
    if not np.isfinite(dem).all() or dem.min() < -1e4:
        sys.exit("DEM window has no-data cells")
    ortho = window(ORTHO, 4).reshape(2 * HALF, 2 * HALF, 4).mean(axis=2)

    dx1, dy1 = kx, 1.0
    slope1 = slope_deg(dem, dx1, dy1)
    n4 = 2 * HALF // CELL
    elev4 = dem.reshape(n4, CELL, n4, CELL).mean(axis=(1, 3))
    slope4 = slope_deg(elev4, CELL * kx, CELL)
    rough4 = np.clip(slope1.reshape(n4, CELL, n4, CELL).std(axis=(1, 3)) / 3.1, 0, 1)
    sky4 = sky_view(elev4, CELL * kx, CELL)
    size_x, size_z = 2 * HALF * kx, 2 * HALF

    dest.joinpath("app").mkdir(parents=True, exist_ok=True)
    dest.joinpath("terrain").mkdir(exist_ok=True)
    dest.joinpath("layers").mkdir(exist_ok=True)
    np.concatenate([a.astype("<f4").ravel() for a in (elev4, slope4, sky4, rough4)]).tofile(dest / "app/grid.bin")

    img = Image.fromarray(ortho.astype(np.uint8), "L").resize((2048, 2048), Image.LANCZOS)
    img.save(dest / "terrain/ortho.jpg", quality=85)
    tex = io.BytesIO()
    img.save(tex, "JPEG", quality=80)
    (dest / "terrain/terrain.glb").write_bytes(glb(elev4, tex.getvalue(), size_x, size_z))

    q = np.clip(np.round(slope1 / 0.25), 0, 254).astype(np.uint8)
    Image.fromarray(q, "L").save(dest / "layers/hires-slope.png", optimize=True)
    gy, gx = np.gradient(dem, dy1, dx1)
    gy = -gy
    az, alt = math.radians(315.0), math.radians(45.0)
    lx, ly, lz = math.cos(alt) * math.sin(az), math.cos(alt) * math.cos(az), math.sin(alt)
    shade = np.clip((lz - gx * lx - gy * ly) / np.sqrt(1 + gx * gx + gy * gy) * 255, 0, 255).astype(np.uint8)
    Image.fromarray(shade, "L").save(dest / "layers/hires-shade.jpg", quality=85)
    (dest / "layers/hires.json").write_text(json.dumps({
        "source": "USGS MSL Gale merged HiRISE DEM mosaic, 1 m (v3)",
        "grid": {"rows": 2 * HALF, "cols": 2 * HALF, "cell": [round(dx1, 4), 1.0], "x0": -size_x / 2, "z0": -HALF},
        "slope": {"file": "hires-slope.png", "step": 0.25, "nodata": 255},
        "shade": {"file": "hires-shade.jpg", "azimuth": 315, "altitude": 45},
    }, indent=1) + "\n")

    by_rmc = {p["RMC"]: (i, p) for i, p in enumerate(wps)}
    stops = []
    for rmc in STOP_IDS:
        i, p = by_rmc[rmc]
        nxt = next((q["sol"] for q in wps[i + 1:] if q["sol"] > p["sol"]), p["sol"] + 1)
        x, z = (p["easting"] - E0) * kx, N0 - p["northing"]
        r, c = int((z + HALF) // CELL), int((x + size_x / 2) // (CELL * kx))
        stops.append({"id": f"msl-{rmc}", "xz": [round(x, 1), round(z, 1)], "elev": round(float(elev4[r, c]), 1),
                      "lat": round(p["lat"], 8), "lon": round(p["lon"], 8), "sols": [p["sol"], max(p["sol"], nxt - 1)]})
    sols = set()
    for s in stops:
        sols.update(range(s["sols"][0], s["sols"][1] + 1))
    (dest / "weather.json").write_text(json.dumps(weather(sys.argv[2], sols), indent=1) + "\n")

    (dest / "app/app.json").write_text(json.dumps({
        "terrain": {"glb": "terrain/terrain.glb", "ortho": "terrain/ortho.jpg", "size": [size_x, size_z],
                    "elev_min": round(float(elev4.min()), 1), "elev_max": round(float(elev4.max()), 1),
                    "center": {"lat": round(lat0, 8), "lon": round(lon0, 8)}},
        "grid": {"rows": n4, "cols": n4, "cell": [round(CELL * kx, 4), CELL], "x0": -size_x / 2, "z0": -HALF,
                 "file": "grid.bin"},
        "stops": stops,
        "credits": ["Terrain: NASA/JPL/University of Arizona, USGS (MSL Gale HiRISE DEM and orthophoto mosaics)",
                    "Curiosity waypoints: NASA/JPL-Caltech MMGIS",
                    "Weather: Curiosity REMS, NASA/JPL-Caltech/CAB(CSIC-INTA)"],
    }, indent=1) + "\n")
    print(f"wrote Gale site to {dest}: slope median {np.median(slope4):.1f} deg, sky {sky4.min():.2f}-{sky4.max():.2f}")


main()
