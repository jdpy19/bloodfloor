# Blood engine

Bloodfloor 0.6 uses the same compiled Blood module for the studio, API, command line, exported kit and assistant reviews. A project contains the inputs and evidence. Each review recalculates the results. A saved fingerprint identifies the design. Record the software commit, module digest and policy version with any comparison you intend to reproduce.

## Where to make a change

| Responsibility | Source |
| --- | --- |
| Ground and upper floor plans, cutouts, dimension chains and stair runs | [drawing_sheets.blood](../engine/drawing_sheets.blood) |
| Sheet extents, dimensions, wall clipping, openings and CAD path transforms | [drawing.blood](../engine/drawing.blood) and [drawing_cad.blood](../engine/drawing_cad.blood) |
| Elevations, sections, camera and depth ordering | [drawing_profiles.blood](../engine/drawing_profiles.blood) and [drawing_axon.blood](../engine/drawing_axon.blood) |
| Parcel layout, scale, page placement and print frames | [plot.blood](../engine/plot.blood) and [print.blood](../engine/print.blood) |
| Worksheet limits, dependencies, transferred reactions and batch findings | [worksheet.blood](../engine/worksheet.blood) |
| Source selection, evidence, office packets and review order | [standards.blood](../engine/standards.blood) |
| Proposal identity, edit authorization, model changes and review differences | [revision.blood](../engine/revision.blood) |
| Log sequence, active ticket order and milestone progress | [history.blood](../engine/history.blood) |
| Structural reactions, load paths, stress, deflection, thermal loss, power and water | [engineering.blood](../engine/engineering.blood) |
| Survey placement, clearance, utilities, drainage, terrain and site totals | [civil.blood](../engine/civil.blood) |
| Building objects, intersections, rooms, flight geometry, template and takeoffs | [model.blood](../engine/model.blood) |
| Site envelope, profiles and IFC dimensions | [geometry.blood](../engine/geometry.blood) |
| Pixel calibration, coordinate transforms and decimal field comparisons | [measurement.blood](../engine/measurement.blood) |
| Arithmetic used at critical beam and parcel boundaries | [beam_power.blood](../engine/beam_power.blood) and [projection.blood](../engine/projection.blood) |
| Area, stair, parcel, elevation and measurement comparisons | [check.blood](../engine/check.blood) |
| Scope, authority, requirements, findings, checklists, gate routing and release policy | [verification.blood](../engine/verification.blood) |
| Plan editions, stale records, closure requirements, handover and milestone order | [records.blood](../engine/records.blood) |

JavaScript and TypeScript supply the host. They handle browser events and file I/O, authentication, persistence, object schemas, form metadata, revision identities, reference text and the rendering of results in JSON, HTML, SVG, DXF and IFC. Blood validates object links. Host adapters marshal values and map returned codes to text. The CLI retains an independent unconditional denial of release. The previous calculation engine is absent from the distribution.

The offline kit includes three data catalogs. [Engineering labels](../domain/engineering.json) and [workflow stages](../domain/stages.json) supply display text. The [standards register](../domain/standards.json) supplies the evidence and limits of each reference. Selecting a source is a Blood decision. A URL alone cannot establish jurisdiction.

## Contract

[The adapter](../domain/blood.js) checks ABI revision 6 and the release guard on installation. The web client must finish loading the module before opening a project. Offline Node clients can load the same file synchronously. Missing or incompatible modules stop the operation. Keep the entire kit together when copying it.

The host bounds and validates the input shape. It passes numeric arrays as binary64 values, identifiers as UTF-8 bytes, and lengths as element counts. A transfer owns its allocation for one call and frees it on return or exception. Copy outputs before freeing the slice. Reacquire views after calls that can grow memory. Each discipline decodes its own status codes. Never interpret an unknown code as a pass.

The revision interface receives pairs of JSON values from one host encoder. It compares canonicalized arrays of prior records in order. An existing event or plan must survive unchanged at its original index. For edits, the original order of properties is preserved for display. The private comparison wire uses a one-element array for negative zero in otherwise scalar fields. This keeps its sign when a value changes. Neither the persisted format nor the design digest uses that tag.

Dimensions use inches in the building model and international feet in the local site frame. The exported IFC mass uses metres. Geographic input is a local tangent-plane estimate. It cannot establish survey control. The as-built comparator subtracts decimal digits and compares the signed result with an entered tolerance before formatting. No epsilon is added to a user's acceptance limit.

## Reproduce the release checks

Use a full checkout, Node.js 24.24.0 on Linux x86-64, Python 3, zip, unzip and the compiler tools in [the workflow](../.github/workflows/verify.yml). Use the [pinned Debian amd64 LLVM 19.1.7 packages](../scripts/llvm19.sha256) and the pinned Blood archive. Check every digest before extracting into a temporary directory. LLVM 19.1.1 produced different WebAssembly bytes in the Ubuntu 24.04 workflow. The release check requires identical bytes. Put Blood 0.0.27 and the LLVM 19 tools first in PATH.

```sh
npm ci --ignore-scripts
npm run check
npm run equivalence
sh build-engine.sh
git diff --exit-code -- engine/fieldwork.wasm public/fieldwork.wasm
npm run coverage:blood
npm run standards -- BF-BLOOD
```

The [differential suite](../test/qa/equivalence.mjs) extracts releases 0.4 and 0.5 from pinned Git commits into separate temporary directories. Each run resets the generator to the same seed. It compares generated projects, unrounded numbers, statuses, evidence, packet rows, design identity, proposed edits, full model imports, SVG and DXF. Numeric comparisons use exact equality, including the sign of zero. The test fixes generated IFC IDs and removes the export timestamp for comparison. It checks results on both sides of a beam limit and tests an east wall touching a freshly projected parcel. A one-bit difference can change the decision. The reference platform matters because host math libraries can round differently.

The [coverage test](../test/qa/blood_coverage.py) inventories source functions, requires every name in a separate symbolized WebAssembly build and inserts entry counters into that temporary module. It runs the extracted kit against the instrumented module. Missing and unexecuted functions fail the check. Production bytes receive no counters. The normal tests and differential suite run against the distributed module.

Coverage measures Blood function entry. It cannot establish Blood line or branch coverage. The independent [V8 gate](../scripts/coverage.mjs) checks executable lines, functions and branches across the enumerated host runtime. Native and VM tests run with the verdict cache disabled. These checks sample a finite input space. Preserve prior reference commits and document any intentional change in behavior with its standard, new tests and policy implications.

The coverage command also reports the language mix by physical lines in authored runtime sources, including comments and blank lines. It uses the full host inventory from the coverage gate. It excludes Blood test blocks, the package manifest, other tests, build tooling, JSON data, dependencies and generated artifacts. The share measures source size. It does not measure time spent in WebAssembly or test completeness.

## Decision and notices

Use [BF-BLOOD and the discipline decisions](../assurance/decisions.mjs) for the reasoning behind the module, including IEEE 754, NIST units, ISO/IEC/IEEE 29119-2 and the W3C WebAssembly binary format. See [project references](PRODUCT-STANDARDS.md) for scope and authority. An automatic result supplies evidence for review. It cannot approve a drawing, verify a professional seal or release construction.

The arithmetic adaptations retain the Arm and Sun permission notices in the source files above. The build embeds those notices in the WebAssembly license section for standalone distribution.
