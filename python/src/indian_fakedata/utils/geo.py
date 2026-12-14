"""
Geospatial Point Generator (v2.1.0, item 2)

Mirrors the TypeScript implementation (src/utils/geo.ts): every profile
gets a ``geo`` block with an approximate latitude/longitude. Points are
drawn around the state capital anchor with an urban/rural spread, clamped
inside a generous state bounding box, so a point always lands in its own
state (district-level polygons are not bundled, and the docs say so
plainly).

Runs on an isolated per-profile stream: zero impact on seeded output.
"""

import math

from indian_fakedata.core.sampler import gaussian_sample

# Anchors are state/UT capitals; bboxes are deliberately generous.
STATE_GEO = {
    "andhra_pradesh": {"anchor": (16.51, 80.52), "bbox": (12.6, 19.3, 76.7, 84.8)},
    "arunachal_pradesh": {"anchor": (27.08, 93.61), "bbox": (26.6, 29.5, 91.5, 97.4)},
    "assam": {"anchor": (26.14, 91.74), "bbox": (24.0, 28.1, 89.7, 96.1)},
    "bihar": {"anchor": (25.59, 85.14), "bbox": (24.3, 27.6, 83.3, 88.3)},
    "chhattisgarh": {"anchor": (21.25, 81.63), "bbox": (17.8, 24.1, 80.2, 84.4)},
    "goa": {"anchor": (15.49, 73.83), "bbox": (14.8, 15.9, 73.7, 74.4)},
    "gujarat": {"anchor": (23.22, 72.65), "bbox": (20.1, 24.8, 68.1, 74.6)},
    "haryana": {"anchor": (30.73, 76.78), "bbox": (27.3, 31.0, 74.4, 77.4)},
    "himachal_pradesh": {"anchor": (31.10, 77.17), "bbox": (30.2, 33.3, 75.4, 79.1)},
    "jammu_kashmir": {"anchor": (34.08, 74.80), "bbox": (32.2, 37.1, 73.8, 80.4)},
    "jharkhand": {"anchor": (23.34, 85.31), "bbox": (21.9, 25.4, 83.3, 87.9)},
    "karnataka": {"anchor": (12.97, 77.59), "bbox": (11.6, 18.5, 74.0, 78.7)},
    "kerala": {"anchor": (8.52, 76.94), "bbox": (8.1, 12.9, 74.5, 77.5)},
    "madhya_pradesh": {"anchor": (23.26, 77.41), "bbox": (21.0, 27.0, 74.0, 83.0)},
    "maharashtra": {"anchor": (19.08, 72.88), "bbox": (15.6, 22.2, 72.6, 81.0)},
    "manipur": {"anchor": (24.81, 93.94), "bbox": (23.8, 25.7, 92.9, 94.8)},
    "meghalaya": {"anchor": (25.58, 91.89), "bbox": (25.0, 26.2, 89.8, 92.8)},
    "mizoram": {"anchor": (23.73, 92.72), "bbox": (21.9, 24.6, 92.2, 93.7)},
    "nagaland": {"anchor": (25.67, 94.11), "bbox": (25.1, 27.0, 93.3, 95.2)},
    "odisha": {"anchor": (20.30, 85.83), "bbox": (17.8, 22.6, 81.3, 87.6)},
    "punjab": {"anchor": (30.73, 76.78), "bbox": (29.5, 32.6, 73.8, 77.0)},
    "rajasthan": {"anchor": (26.91, 75.79), "bbox": (23.0, 30.3, 69.4, 78.3)},
    "sikkim": {"anchor": (27.34, 88.61), "bbox": (27.0, 28.2, 88.0, 88.9)},
    "tamil_nadu": {"anchor": (13.08, 80.27), "bbox": (8.0, 13.6, 76.1, 80.4)},
    "telangana": {"anchor": (17.39, 78.49), "bbox": (15.8, 20.0, 77.1, 81.4)},
    "tripura": {"anchor": (23.83, 91.29), "bbox": (22.9, 24.6, 90.8, 92.0)},
    "uttar_pradesh": {"anchor": (26.85, 80.95), "bbox": (23.8, 31.0, 77.0, 84.8)},
    "uttarakhand": {"anchor": (30.32, 78.03), "bbox": (28.7, 31.5, 77.5, 81.1)},
    "west_bengal": {"anchor": (22.57, 88.36), "bbox": (21.5, 27.2, 85.8, 90.0)},
    "delhi": {"anchor": (28.61, 77.21), "bbox": (28.4, 28.9, 76.8, 77.4)},
    "chandigarh": {"anchor": (30.73, 76.78), "spreadKm": {"urban": 2, "rural": 4}},
    "puducherry": {"anchor": (11.94, 79.83), "spreadKm": {"urban": 6, "rural": 12}},
    "andaman_nicobar": {"anchor": (11.62, 92.73), "bbox": (6.7, 13.7, 92.2, 94.0)},
    "dadra_nagar_haveli": {"anchor": (20.27, 73.02), "spreadKm": {"urban": 4, "rural": 8}},
    "daman_diu": {"anchor": (20.42, 72.83), "spreadKm": {"urban": 5, "rural": 10}},
    "lakshadweep": {"anchor": (10.57, 72.64), "spreadKm": {"urban": 20, "rural": 60}},
}

# India-wide fallback when the state id is unknown
_FALLBACK = {"anchor": (21.0, 78.0), "bbox": (6.5, 37.5, 68.0, 97.5)}


def state_geo_bounds(state_id):
    """Bounding box for a state id (None for tiny scattered UTs)."""
    g = STATE_GEO.get(state_id)
    return g.get("bbox") if g else None


def state_geo_anchor(state_id):
    """Anchor point for a state id (capital)."""
    return STATE_GEO.get(state_id, _FALLBACK)["anchor"]


def _round4(v):
    return round(v * 10000) / 10000


# District HQ anchors (lat, lon) — mirrors src/utils/geo.ts. With a
# district the point clusters there; without a known district a
# deterministic hash point inside the state bbox is used.
DISTRICT_GEO = {
    "maharashtra": {
        "mumbai city": (19.076, 72.877), "mumbai suburban": (19.214, 72.952),
        "thane": (19.218, 72.978), "palghar": (19.695, 72.765),
        "raigad": (18.64, 72.87), "ratnagiri": (16.99, 73.3),
        "sindhudurg": (16.21, 73.62), "pune": (18.52, 73.856),
        "satara": (17.68, 73.99), "sangli": (16.85, 74.58),
        "solapur": (17.66, 75.9), "kolhapur": (16.7, 74.23),
        "nashik": (19.99, 73.79), "dhule": (20.9, 74.78),
        "nandurbar": (21.37, 74.24), "jalgaon": (21.0, 75.56),
        "ahmednagar": (19.09, 74.74), "beed": (18.98, 75.76),
        "latur": (18.4, 76.56), "dharashiv": (18.18, 75.24),
        "nanded": (19.15, 77.31), "parbhani": (19.26, 76.78),
        "hingoli": (19.72, 77.15), "chhatrapati sambhajinagar": (19.876, 75.34),
        "jalna": (19.83, 75.88), "buldana": (20.53, 76.18),
        "akola": (20.7, 77.0), "washim": (20.11, 77.14),
        "amravati": (20.93, 77.75), "yavatmal": (20.39, 78.13),
        "wardha": (20.74, 78.6), "nagpur": (21.145, 79.088),
        "bhandara": (21.16, 79.66), "gondia": (21.46, 80.22),
        "gadchiroli": (20.18, 80.0), "chandrapur": (19.95, 79.3),
    },
    "andhra_pradesh": {
        "visakhapatnam": (17.69, 83.22), "anakapalli": (17.69, 83.0),
        "srikakulam": (18.3, 83.9), "vizianagaram": (18.11, 83.4),
        "parvathipuram manyam": (18.76, 83.43),
        "alluri sitharama raju": (18.03, 82.5), "east godavari": (17.0, 81.78),
        "kakinada": (16.96, 82.24), "dr. b.r. ambedkar konaseema": (16.71, 82.08),
        "west godavari": (16.54, 81.52), "eluru": (16.71, 81.1),
        "krishna": (16.18, 81.13), "ntr": (16.51, 80.52),
        "guntur": (16.3, 80.44), "bapatla": (15.9, 80.47),
        "palnadu": (16.12, 80.13), "prakasam": (15.5, 80.05),
        "sri potti sriramulu nellore": (14.44, 79.99), "tirupati": (13.63, 79.42),
        "chittoor": (13.22, 79.1), "annamayya": (13.72, 78.75),
        "ysr kadapa": (14.47, 78.82), "ananthapuramu": (14.68, 77.6),
        "sri sathya sai": (14.17, 77.81), "kurnool": (15.83, 78.04),
        "nandyal": (15.48, 78.48),
    },
    "telangana": {
        "hyderabad": (17.385, 78.486), "medchal-malkajgiri": (17.55, 78.5),
        "rangareddy": (17.4, 78.3), "sangareddy": (17.61, 78.08),
        "medak": (18.05, 78.26), "nizamabad": (18.67, 78.09),
        "kamareddy": (18.32, 78.34), "adilabad": (19.67, 78.53),
        "kumuram bheem asifabad": (19.36, 79.35), "nirmal": (19.1, 78.35),
        "mancherial": (18.87, 79.44), "karimnagar": (18.44, 79.13),
        "rajanna sircilla": (18.38, 78.98), "peddapalli": (18.61, 79.47),
        "jagtial": (18.8, 78.94), "warangal": (17.97, 79.59),
        "hanumakonda": (18.0, 79.58), "jangaon": (17.72, 79.18),
        "khammam": (17.25, 80.15), "bhadradri kothagudem": (17.55, 80.62),
        "mahabubabad": (17.61, 79.85), "jayashankar bhupalpally": (18.2, 80.1),
        "mulugu": (18.17, 79.93), "nalgonda": (17.05, 79.27),
        "suryapet": (17.14, 79.62), "yadadri bhuvanagiri": (17.57, 78.97),
        "mahabubnagar": (16.74, 77.99), "nagarkurnool": (16.52, 78.02),
        "wanaparthy": (16.36, 78.06), "narayanpet": (16.74, 77.5),
        "jogulamba gadwal": (15.9, 77.8), "vikarabad": (17.33, 77.9),
        "siddipet": (18.1, 78.85),
    },
    "goa": {"north goa": (15.49, 73.83), "south goa": (15.28, 73.96)},
    "karnataka": {"bengaluru urban": (12.97, 77.59), "mysuru": (12.3, 76.62)},
    "tamil_nadu": {"chennai": (13.08, 80.27), "coimbatore": (11.02, 76.96), "madurai": (9.93, 78.12)},
    "kerala": {"thiruvananthapuram": (8.52, 76.94), "ernakulam": (9.97, 76.29)},
    "west_bengal": {"kolkata": (22.57, 88.36), "howrah": (22.59, 88.31)},
    "gujarat": {"ahmedabad": (23.03, 72.58), "surat": (21.17, 72.83)},
    "rajasthan": {"jaipur": (26.91, 75.79), "jodhpur": (26.24, 73.0)},
    "uttar_pradesh": {"lucknow": (26.85, 80.95), "agra": (27.18, 78.01), "varanasi": (25.32, 82.99)},
    "madhya_pradesh": {"bhopal": (23.26, 77.41), "indore": (22.72, 75.86)},
    "bihar": {"patna": (25.59, 85.14)},
    "jharkhand": {"ranchi": (23.34, 85.31)},
    "punjab": {"ludhiana": (30.9, 75.85), "amritsar": (31.63, 74.87)},
    "haryana": {"gurugram": (28.46, 77.03), "faridabad": (28.41, 77.31)},
    "odisha": {"khordha": (20.3, 85.82), "cuttack": (20.46, 85.88)},
    "assam": {"kamrup metropolitan": (26.14, 91.74)},
    "delhi": {"new delhi": (28.61, 77.21)},
}


def _district_fallback_anchor(state_id, district, g):
    h = 0x811C9DC5
    for ch in f"{state_id}:{district.lower()}":
        h ^= ord(ch)
        h = (h * 0x01000193) & 0xFFFFFFFF
    h2 = ((h ^ 0x9E3779B9) * 0x01000193) & 0xFFFFFFFF
    if "bbox" in g:
        min_lat, max_lat, min_lon, max_lon = g["bbox"]
        frac_lat = (h % 10000) / 10000
        frac_lon = (h2 % 10000) / 10000
        m_lat = (max_lat - min_lat) * 0.08
        m_lon = (max_lon - min_lon) * 0.08
        return (min_lat + m_lat + frac_lat * (max_lat - min_lat - 2 * m_lat),
                min_lon + m_lon + frac_lon * (max_lon - min_lon - 2 * m_lon))
    return g["anchor"]


def generate_geo(state_id, area_type, rng, district=None):
    """
    Approximate point for a profile. With a district, clusters around
    that district; without one, capital anchor (old behaviour). Always
    clamped inside the state bounding box.
    """
    g = STATE_GEO.get(state_id, _FALLBACK)
    district_anchor = None
    if district:
        district_anchor = (DISTRICT_GEO.get(state_id, {}).get(district.lower())
                           or _district_fallback_anchor(state_id, district, g))
    lat0, lon0 = district_anchor or g["anchor"]

    if district_anchor:
        sigma_km = 6 if area_type == "urban" else 18
    elif "spreadKm" in g:
        sigma_km = g["spreadKm"]["urban"] if area_type == "urban" else g["spreadKm"]["rural"]
    elif "bbox" in g:
        min_lat, max_lat, min_lon, max_lon = g["bbox"]
        diag_km = math.hypot((max_lat - min_lat) * 111,
                             (max_lon - min_lon) * 111 * math.cos(math.radians(lat0)))
        divisor = 20 if area_type == "urban" else 6
        sigma_km = max(2, diag_km / divisor)
    else:
        sigma_km = 4 if area_type == "urban" else 15

    lat = lat0 + gaussian_sample(0, sigma_km / 111, rng)
    lon = lon0 + gaussian_sample(0, sigma_km / (111 * math.cos(math.radians(lat0))), rng)

    if "bbox" in g:
        min_lat, max_lat, min_lon, max_lon = g["bbox"]
        return {"latitude": _round4(min(max_lat, max(min_lat, lat))),
                "longitude": _round4(min(max_lon, max(min_lon, lon)))}
    return {"latitude": _round4(lat), "longitude": _round4(lon)}
