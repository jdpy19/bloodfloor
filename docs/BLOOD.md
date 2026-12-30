# Blood engine

Bloodfloor 0.5 uses the same compiled Blood module for the studio, API, command line, exported kit and assistant reviews. A project contains the inputs and evidence. Each review recalculates the results. A saved fingerprint identifies the design. Record the software commit, module digest and policy version with any comparison you intend to reproduce.

## Where to make a change

| Responsibility | Source |
| --- | --- |
| Structural reactions, load paths, stress, deflection, thermal loss, power and water | [engineering.blood](../engine/engineering.blood) |
| Survey placement, clearance, utilities, drainage, terrain and site totals | [civil.blood](../engine/civil.blood) |
| Building objects, intersections, rooms, flight geometry, template and takeoffs | [model.blood](../engine/model.blood) |
| Site envelope, profiles and IFC dimensions | [geometry.blood](../engine/geometry.blood) |
| Pixel calibration, coordinate transforms and decimal field comparisons | [measurement.blood](../engine/measurement.blood) |
| Arithmetic used at critical beam and parcel boundaries | [beam_power.blood](../engine/beam_power.blood) and [projection.blood](../engine/projection.blood) |
| Area, stair, parcel, elevation and measurement comparisons | [check.blood](../engine/check.blood) |
| Scope, authority, requirements, findings, checklists, gate routing and release policy | [verification.blood](../engine/verification.blood) |
| Plan editions, stale records, closure requirements, handover and milestone order | [records.blood](../engine/records.blood) |

JavaScript and TypeScript supply the host. They handle browser events and file I/O, authentication, persistence, object schemas, form metadata, revision identities, reference text and the rendering of results in JSON, HTML, SVG, DXF and IFC. They resolve object references, marshal values and map returned codes to text. The CLI retains an independent unconditional denial of release. The previous calculation engine is absent from the distribution.

## Contract

[The adapter](../domain/blood.js) checks ABI revision 5 and the release guard on installation. The web client must finish loading the module before opening a project. Offline Node clients can load the same file synchronously. Missing or incompatible modules stop the operation. Keep the entire kit together when copying it.

The host bounds and validates the input shape. It passes numeric arrays as binary64 values, identifiers as UTF-8 bytes, and lengths as element counts. A transfer owns its allocation for one call and frees it on return or exception. Copy outputs before freeing the slice. Reacquire views after calls that can grow memory. Each discipline decodes its own status codes. Never interpret an unknown code as a pass.

Dimensions use inches in the building model and international feet in the local site frame. The exported IFC mass uses metres. Geographic input is a local tangent-plane estimate. It cannot establish survey control. The as-built comparator subtracts decimal digits and compares the signed result with an entered tolerance before formatting. No epsilon is added to a user's acceptance limit.

## Reproduce the release checks

Use a full checkout, Node.js 24.24.0 on Linux x86-64, Python 3, zip, unzip and the compiler tools in [the workflow](../.github/workflows/verify.yml). Keep the pinned compiler archive digest check. Put Blood 0.0.27 and the LLVM 19 tools first in PATH.

```sh
npm ci --ignore-scripts
npm run check
npm run equivalence
sh build-engine.sh
git diff --exit-code -- engine/fieldwork.wasm public/fieldwork.wasm
npm run coverage:blood
npm run standards -- BF-BLOOD
```

The [differential suite](../test/qa/equivalence.mjs) extracts the 0.4.0 reference from Git into an isolated temporary directory. It compares generated projects, unrounded numbers, statuses, evidence, packet rows, design identity and drawings. The test fixes generated IFC IDs and removes the export timestamp for comparison. It checks results on both sides of a beam limit and tests an east wall touching a freshly projected parcel. A one-bit difference can change the decision. The reference platform matters because host math libraries can round differently.

The [coverage test](../test/qa/blood_coverage.py) inventories source functions, requires every name in a separate symbolized WebAssembly build and inserts entry counters into that temporary module. It runs the extracted kit against the instrumented module. Missing and unexecuted functions fail the check. Production bytes receive no counters. The normal tests and differential suite run against the distributed module.

Coverage measures Blood function entry. It cannot establish Blood line or branch coverage. The independent [V8 gate](../scripts/coverage.mjs) checks executable lines, functions and branches across the enumerated host runtime. Native and VM tests run with the verdict cache disabled. These checks sample a finite input space. Preserve prior reference commits and document any intentional change in behavior with its standard, new tests and policy implications.

## Decision and notices

Use [BF-BLOOD and the discipline decisions](../assurance/decisions.mjs) for the reasoning behind the module, including IEEE 754, NIST units, ISO/IEC/IEEE 29119-2 and the W3C WebAssembly binary format. See [project references](PRODUCT-STANDARDS.md) for scope and authority. An automatic result supplies evidence for review. It cannot approve a drawing, verify a professional seal or release construction.

The arithmetic adaptations retain the Arm and Sun permission notices in the source files above. The build embeds those notices in the WebAssembly license section for standalone distribution.
