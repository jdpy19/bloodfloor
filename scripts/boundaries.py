"""Prepare the Indiana jurisdiction snapshot for review. Use Python 3.12 with
Shapely 2.2.0 (GEOS 3.14.1) and curl for optional HTTPS downloads.

    python scripts/boundaries.py /private/snapshot 2026-12-30 --fetch > candidate.json
    python scripts/boundaries.py /private/snapshot 2026-12-30 > replay.json
    cmp candidate.json replay.json

Use a new private directory for each download. Compare source hashes, coverage,
names and ambiguous areas before publishing metadata or replacing any snapshot.
A download date does not establish when a boundary took effect. These public
GIS layers support geographic discovery only. Confirm reuse terms independently.
Hamilton County retains its data. Indianapolis and Marion County provide their
geometries for general reference without a warranty of accuracy or legal effect.
"""

import argparse
from collections import defaultdict
from datetime import date
import hashlib
import json
from pathlib import Path
import subprocess

import shapely as geo
from shapely.geometry import MultiPolygon, mapping, shape

HAM = "Hamilton County, Indiana"
MAR = "Marion County, Indiana"
HUB = "https://gis1.hamiltoncounty.in.gov/arcgis/rest/services/"
INDY = "https://gis.indy.gov/server/rest/services/OpenData/OpenData_Boundaries/MapServer/"
QUERY = "/query?where=1%3D1&outFields=*&outSR=4326&f=geojson"
# Each response must be complete. Review any change in feature counts.
LAYERS = {
    "hamcounty": (HAM, "county", None, 1, "Hamilton County Surveyor’s Office · County boundary",
                  HUB + "HamCoBoundary/MapServer/0"),
    "hamcity": (HAM, "city", "MUNI", 8, "Hamilton County GIS · Corporate limits",
                HUB + "HamCoCorporateLimits/MapServer/2"),
    "hamplan": (HAM, "planning", "LAYER", 20, "Hamilton County GIS · Planning jurisdictions",
                HUB + "HamCoPlanning/MapServer/0"),
    "mar9": (MAR, "county", None, 1, "Indianapolis and Marion County GIS · County boundary", INDY + "9"),
    "mar6": (MAR, "city", "CITYNAME", 19, "Indianapolis and Marion County GIS · Cities and towns", INDY + "6"),
}
# Reconcile the local labels to the January 1, 2026 incorporated place roster
# in https://www2.census.gov/geo/tiger/TIGER2026/PLACE/tl_2026_18_place.zip .
# Highwoods is a historical polygon within the Indianapolis balance.
LABELS = {
    "NORTH CROW'S NEST": "North Crows Nest", "CROW'S NEST": "Crows Nest",
    "SPRING HILLS": "Spring Hill", "HIGHWOODS": "Indianapolis",
    "HAMILTON COUNTY PLAN COMMISSION": "Hamilton County",
}


def read_layer(directory, key, url, fetch):
    path = directory / (key + ".geojson")
    if fetch:
        data = subprocess.check_output([
            "curl", "--fail", "--silent", "--show-error", "--max-time", "60",
            "--max-filesize", "16000000", "--proto", "=https", url + QUERY,
        ])
        with path.open("xb") as output:
            output.write(data)
    else:
        data = path.read_bytes()
    response = json.loads(data)
    if response.get("type") != "FeatureCollection" or response.get("exceededTransferLimit"):
        raise ValueError(f"Invalid or partial {key} response")
    return response["features"], hashlib.sha256(data).hexdigest()


def polygon_parts(geometry):
    if geometry.geom_type == "Polygon":
        yield geometry
    elif geometry.geom_type in ("MultiPolygon", "GeometryCollection"):
        for child in geometry.geoms:
            yield from polygon_parts(child)


def repair(key, feature):
    raw = shape(feature["geometry"])
    if not raw.is_valid:
        # Two self-touching Hamilton planning rings need GEOS polygon repair.
        label = feature["properties"].get("LAYER")
        if key != "hamplan" or label not in ("SHERIDAN", "NOBLESVILLE"):
            raise ValueError(f"Review invalid {key} geometry")
        raw = geo.make_valid(raw)
    result = geo.union_all(list(polygon_parts(raw)))
    if result.is_empty or not result.is_valid or not geo.box(-87, 39, -85, 41).covers(result):
        raise ValueError(f"Check {key} geometry or reference system")
    return result


def rounded(values):
    if isinstance(values, (list, tuple)):
        return [rounded(value) for value in values]
    return round(values, 7)


def make_feature(key, polygons):
    # RFC 7946 order and orientation. Keep islands and holes. Never adjust a
    # municipal boundary to force agreement with a planning district.
    original = geo.union_all(polygons)
    reduced = geo.set_precision(original, 1e-7)
    if reduced.geom_type == "Polygon":
        reduced = MultiPolygon([reduced])
    if reduced.geom_type != "MultiPolygon" or reduced.is_empty:
        raise ValueError(f"Unusable boundary for {key}")
    coords = rounded(mapping(geo.orient_polygons(reduced))["coordinates"])
    geometry = {"type": "MultiPolygon", "coordinates": coords}
    result = shape(geometry)
    # Local conversion bound on degrees for this precision check only.
    displacement = geo.hausdorff_distance(original.boundary, result.boundary) * 112000
    if not result.is_valid or not displacement < 0.5:
        raise ValueError(f"Review precision change for {key}")
    properties = dict(zip(("county", "kind", "name", "source"), key))
    return {"type": "Feature", "properties": properties, "geometry": geometry}


def build(directory, retrieved, fetch):
    if fetch:
        directory.mkdir(parents=True, exist_ok=True)
    groups = defaultdict(list)
    sources = {}
    for key, (county, kind, field, count, title, url) in LAYERS.items():
        rows, digest = read_layer(directory, key, url, fetch)
        if len(rows) != count:
            raise ValueError(f"Review {key} feature count before refreshing")
        sources[key] = {"title": title, "url": url, "sha256": digest, "features": count}
        for row in rows:
            name = county
            if field:
                raw = row["properties"][field]
                name = LABELS.get(raw, raw.title()) + ", Indiana"
            groups[(county, kind, name, key)].append(repair(key, row))
    if len(groups) != 35:
        raise ValueError("Review jurisdiction names")
    return {"type": "FeatureCollection", "retrieved": retrieved.isoformat(),
            "query": QUERY, "sources": sources,
            "features": [make_feature(key, rows) for key, rows in sorted(groups.items())]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("retrieved", type=date.fromisoformat)
    parser.add_argument("--fetch", action="store_true")
    args = parser.parse_args()
    print(json.dumps(build(args.directory, args.retrieved, args.fetch),
                     ensure_ascii=False, separators=(",", ":"), allow_nan=False))
