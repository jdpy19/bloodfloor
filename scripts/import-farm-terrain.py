"""Rebuild the illustrative Option 1 ground surface from two public snapshots.

Run at the repository root with Node, Python 3.12, NumPy 2.3.5, SciPy 1.17.0
and Shapely 2.2.0 (GEOS 3.14.1). No network requests occur during a build.

    curl -fsSL https://bakerjamesfarm.com/maps/planning-terrain.geojson -o /tmp/terrain.geojson
    curl -fsSL https://bakerjamesfarm.com/maps/planning-water-rights.geojson -o /tmp/water.geojson
    python scripts/import-farm-terrain.py /tmp/terrain.geojson /tmp/water.geojson > /tmp/ground.json
    cmp /tmp/ground.json domain/farmTerrain.json

Review the source, projection, units, registration and study limits before
changing either pin. The sample spacing does not establish survey precision.
"""

import hashlib
import json
import math
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy.spatial import Delaunay
from scipy.interpolate import LinearNDInterpolator
import shapely as geo


def snapshot(path, expected):
    raw = Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Unexpected source revision for {path}')
    return json.loads(raw)


def local(pair):
    # BF-DEVELOPMENT. Match the Option 1 local foot plane in bakerJamesFarm.js.
    lon, lat = pair
    return round((lon + 86.019) * 279893.654181, 3), round((40.066 - lat) * 364291.014388, 3)


def build(terrain, water, farm):
    meta = terrain['metadata']
    contours, flow, samples = [], [], {}
    for feature in terrain['features']:
        z = feature['properties']['elevationFt']
        shape = feature['geometry']
        paths = shape['coordinates'] if shape['type'] == 'MultiLineString' else [shape['coordinates']]
        for path in paths:
            pts = list(map(local, path))
            for part in geo.get_parts(geo.intersection(geo.LineString(pts), farm)):
                if part.geom_type == 'LineString' and part.length > 0:
                    contours.append({'z': z, 'points': np.round(part.coords, 3).tolist()})
            # Keep neighboring contours for interpolation near the boundary.
            # Add vertices at most 5 ft apart so long segments have support.
            for a, b in zip(pts, pts[1:]):
                steps = max(1, math.ceil(math.dist(a, b) / 5))
                for i in range(steps + 1):
                    xy = tuple(round(x + (y - x) * (i / steps), 3) for x, y in zip(a, b))
                    if samples.setdefault(xy, z) != z:
                        raise ValueError('Conflicting elevations at one vertex')

    for feature in water['features']:
        props = feature['properties']
        if props['kind'] == 'surface_flow':
            points = list(map(local, feature['geometry']['coordinates']))
            flow.append({'points': points, 'drop': props['demDropFt'], 'run': props['sampleDistanceFt']})

    xy = np.array(list(samples))
    height = np.array(list(samples.values()))
    triangles = Delaunay(xy)
    grid = {'x': -650, 'y': -1200, 'step': 10, 'cols': 186, 'rows': 145}
    y, x = np.indices((grid['rows'], grid['cols']))
    query = np.column_stack((x.ravel(), y.ravel())) * grid['step'] + [grid['x'], grid['y']]
    cells = triangles.find_simplex(query)
    vertices = triangles.simplices[cells]
    z = LinearNDInterpolator(triangles, height)(query)
    # Product screening limits. Skip unsupported cells and breaks of more
    # than one contour interval. Never infer peaks inside closed contours.
    distance = np.linalg.norm(xy[vertices] - query[:, None, :], axis=-1)
    valid = ((cells >= 0) & np.isfinite(z) & geo.intersects_xy(farm, *query.T) &
             (distance.max(axis=1) <= 100) & (np.ptp(height[vertices], axis=1) <= 1))
    grid['z'] = [round(float(h), 2) if ok else None for h, ok in zip(z, valid)]

    return {
        'source': meta['source'],
        'sourceUrl': meta['sourceUrl'],
        'contourUrl': 'https://bakerjamesfarm.com/maps/planning-terrain.geojson',
        'flowUrl': 'https://bakerjamesfarm.com/maps/planning-water-rights.geojson',
        'contourIntervalFt': meta['contourIntervalFt'],
        'horizontalDisplaySimplificationFt': meta['horizontalDisplaySimplificationFt'],
        'verticalReference': 'County elevations in feet. Confirm the vertical datum with survey control.',
        'method': 'Linear interpolation on contour triangles, sampled every 10 ft east and south. Null denotes missing or off-site ground. Flat triangles may hide local peaks and hollows.',
        'status': meta['status'],
        'grid': grid, 'contours': contours, 'flow': flow,
    }


def render(result):
    # Keep one row or polyline per line so a revision can be reviewed.
    def encode(value):
        return json.dumps(value, allow_nan=False, separators=(',', ':'))

    fields = {k: v for k, v in result.items() if k not in ('grid', 'contours', 'flow')}
    grid = dict(result['grid'])
    values = grid.pop('z')
    rows = [values[i:i + grid['cols']] for i in range(0, len(values), grid['cols'])]
    print(json.dumps(fields, indent=2)[:-2] + ',')
    print('  "grid": ' + encode(grid)[:-1] + ',"z":[')
    print(',\n'.join('    ' + encode(row)[1:-1] for row in rows))
    print('  ]},')
    print('  "contours": [')
    print(',\n'.join('    ' + encode(line) for line in result['contours']))
    print('  ],\n  "flow": [')
    print(',\n'.join('    ' + encode(line) for line in result['flow']))
    print('  ]\n}')


if __name__ == '__main__':
    terrain = snapshot(sys.argv[1], '427f55f5a6ae8dd9eb22f6756f556553ed471291b7fd321e53815570752e9df2')
    water = snapshot(sys.argv[2], '8ca0cb1033fb08f00a1caf4cfc7f6ccbc6c445adf76c673c6d1d009ee81bb3de')
    boundary = subprocess.check_output([
        'node', '--input-type=module', '-e',
        "import {farmBoundary} from './domain/bakerJamesFarm.js';console.log(JSON.stringify(farmBoundary))"
    ])
    result = build(terrain, water, geo.Polygon(json.loads(boundary)))
    render(result)
