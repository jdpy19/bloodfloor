"""Independent checks on fresh CLI exports, including actual model dimensions."""
import json
from math import isclose
from pathlib import Path
from subprocess import check_output
from tempfile import TemporaryDirectory

import ezdxf
from ezdxf import bbox
import ifcopenshell
import ifcopenshell.validate
from pypdf import PdfReader


def verify_dxf(path, layer, plan):
    document = ezdxf.readfile(path)
    audit = document.audit()
    assert not audit.errors and not audit.fixes, (audit.errors, audit.fixes)
    assert document.dxfversion == "AC1009"
    model = document.modelspace()
    bounds = bbox.extents(e for e in model if e.dxf.layer == layer)
    assert bounds.has_data
    assert isclose(bounds.size.x, plan["width"], abs_tol=1e-5)
    assert isclose(bounds.size.y, plan["depth"], abs_tol=1e-5)
    print("DXF R12", layer, len(model), "entities, footprint in inches", bounds.size)


def verify_ifc(path, plan):
    model = ifcopenshell.open(path)
    log = ifcopenshell.validate.json_logger()
    ifcopenshell.validate.validate(model, log, express_rules=True)
    assert not log.statements, log.statements[:3]
    assert model.schema == "IFC4"
    lengths = [u for u in model.by_type("IfcSIUnit") if u.UnitType == "LENGTHUNIT"]
    assert len(lengths) == 1 and lengths[0].Name == "METRE" and lengths[0].Prefix is None
    levels = sorted(s.Elevation for s in model.by_type("IfcBuildingStorey"))
    assert len(levels) == 2 and levels[0] == 0
    assert isclose(levels[1], plan["rise"] * 0.0254, abs_tol=1e-8)
    roots = model.by_type("IfcRoot")
    assert len({o.GlobalId for o in roots}) == len(roots)
    assert len(model.by_type("IfcWall")) == 8
    print("IFC4 schema and EXPRESS rules passed, elevations in metres", levels)


if not __debug__:
    raise SystemExit("Enable Python assertions for the interoperability checks")
with TemporaryDirectory() as directory:
    base = Path(directory)
    source = base / "source.json"
    source.write_bytes(check_output(["node", "cli.mjs", "sample"]))
    plan = json.loads(source.read_bytes())["p"]
    for action, fmt, wall in [("export", "dxf", "A-WALL"), ("drawings", "dxf", "L1-A-WALL"), ("export", "ifc", None)]:
        path = base / (action + "." + fmt)
        path.write_bytes(check_output(["node", "cli.mjs", action, fmt, source]))
        if wall:
            verify_dxf(path, wall, plan)
        else:
            verify_ifc(path, plan)
    # BF-DEVELOPMENT. Round-trip the eight editable farm models through
    # the CLI. Compare both the wall envelope and upper story with the
    # actual floor plates. The front porch is outside the wall envelope.
    homes = json.loads(check_output(["node", "--input-type=module", "-e", '''
        import {farmStarter,farmHouses} from "./domain/farmHouses.js";
        console.log(JSON.stringify(farmHouses.map(c=>farmStarter(c))));
    ''']))
    assert len(homes) == 8
    for home in homes:
        source.write_text(json.dumps(home), encoding="utf-8")
        path = base / (home["concept"] + ".dxf")
        path.write_bytes(check_output(["node", "cli.mjs", "drawings", "dxf", source]))
        model = home["work"]["model"]
        for level in model["levels"]:
            plates = [f for f in model["floors"] if f["level"] == level["id"] and f["use"] == "Enclosed"]
            width = max(p["x"] + p["w"] for p in plates) - min(p["x"] for p in plates)
            depth = max(p["y"] + p["d"] for p in plates) - min(p["y"] for p in plates)
            verify_dxf(path, level["id"] + "-A-WALL", {"width": width, "depth": depth})

for suffix, count in [("", 6), ("-study", 20)]:
    pdf = PdfReader(f"public/modern-farmhouse{suffix}.pdf", strict=True)
    assert len(pdf.pages) == len(pdf.outline) == count
    for page in pdf.pages:
        assert page.mediabox.width == 2592 and page.mediabox.height == 1728
        assert "NOT FOR CONSTRUCTION" in " ".join(page.extract_text().split())
    print(count, "PDF pages checked at 36 × 24 inches")
