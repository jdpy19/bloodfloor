# Baker James Farm · Option 1

**Schematic engineering review · 1 January 2027 · Open for coordination**

Use this study to select where to investigate. Keep site staking, bid quantities, member orders and construction on hold. No signed survey, geotechnical report, approved utility profile or dimensioned building set was supplied for these examples. The proposed models use exterior reference illustrations. This review has no professional seal or construction release.

## Decision

Retain the seven-lot study and the original road, sewer and boundary geometry for comparison. Move each new house study off the source drive and lateral. An existing project keeps its saved coordinates. Open **Projects → Start a fresh Option 1 study** for the revised layout. Select **Site coordination** and choose a lot. Check the same footprint under **Open home → Terrain** and on C101.

The seven original placements put the drive ends inside the proposed ground plates. The revised footprints no longer intersect those lines. **The drive and sewer connections remain unfinished.** The references stop short of the new footprints. Confirm vehicle access, walkways, floor levels, drainage, service entries and rights of access together before choosing final positions. No vehicle swept path, structure-to-property setback or vertical pipe clearance has been verified.

## Siting schedule

Shifts are in feet from the source-centered house placements. East and south are positive. Gaps are the shortest horizontal distances in feet from each complete source centerline to any ground plate, including porches. The drive grade column is the change in interpolated existing ground from the road to the drive end divided by horizontal run. The last column compares the trial pad with existing ground at the drive end. Negative means the pad is lower.

| Lot | House | East | South | Drive gap | Sewer gap | Drive grade | Pad minus end (ft) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| F | Modern Farmhouse | −40 | −5 | 22.6 | 21.2 | −2.2% | −1.0 |
| H1 | Brick Manor | −20 | +35 | 28.2 | 26.6 | +1.7% | −1.5 |
| H2 | Cedar House | +4 | +25 | 20.4 | 20.3 | −3.0% | −0.5 |
| H3 | Stone Cottage | +26 | +14 | 21.2 | 20.7 | −0.9% | −0.2 |
| H4 | Woodland House | −26 | +24 | 22.9 | 21.2 | −3.2% | −0.7 |
| H5 | Garden House | −47 | +17 | 25.4 | 21.7 | −1.3% | −0.5 |
| H6 | Orchard Cottage | +25 | +43 | 28.4 | 22.1 | −0.1% | −1.1 |

These offsets are design alternatives. The comparison considered local relief, trial cut and fill, line conflicts and the elevation change near the original drive end. It retained the original orientation of each house. None of these gaps establishes minimum required clearance. Extend and grade the approaches only after surveying the site and resolving entry positions. Check the full longitudinal profile for intermediate high and low points.

## Earthwork comparison

Blood integrates cut and fill separately within the horizontal ground plates. Each trial uses a level surface at the interpolated footprint center, rounded to 0.1 ft. The comparison changes both location and trial elevation. It does not optimize final grade or establish finished floor elevations.

| Lot | Original cut / fill (yd³) | Revised cut / fill (yd³) | Trial pad (ft) | Footprint relief (ft) |
| --- | ---: | ---: | ---: | ---: |
| F | 13 / 21 | 13 / 16 | 799.4 | 1.5 |
| H1 | 89 / 50 | 57 / 38 | 800.3 | 4.8 |
| H2 | 8 / 6 | 7 / 7 | 801.3 | 0.7 |
| H3 | 15 / 4 | 16 / 10 | 799.5 | 1.8 |
| H4 | 28 / 41 | 30 / 39 | 798.3 | 4.2 |
| H5 | 22 / 48 | 16 / 26 | 797.5 | 2.0 |
| H6 | 17 / 6 | 3 / 0 | 798.0 | 0.5 |
| **Total from unrounded results** | **192 / 175** | **143 / 137** | | |

H1 and H5 account for most of the reduction. H3 needs more cut and fill, and H4 still has over 4 ft of relief. Compare alternative positions at those two houses after survey. At H1, increasing the trial pad by 0.5 ft changes the estimate to 33 yd³ cut and 69 yd³ fill. A higher pad alone does not establish a drainage solution.

The [2024 contour study](https://bakerjamesfarm.com/developer/terrain/) uses a 10 ft interpolation grid. The vertical datum remains unverified. The table excludes roads, drives, drainage works, trenches, foundation excavation, temporary slopes, stripping, material suitability and changes in soil volume. Do not use it to infer balanced earthwork, cost savings or disposal quantities.

## Decisions before design development

| Priority | Open issue | Evidence needed to close it |
| --- | --- | --- |
| 1 · Survey and ownership | The source outline is 45.24 ac. The gross lot polygons total 38.21 ac against 31 ac allocated to the seven lots. Roads and corridors can overlap gross lots. | Surveyor and title reviewer reconcile deeds, monuments, rights of way, exclusions and easements. Establish a common projected grid, units, vertical datum and benchmark. Rebuild the lot areas on that control. |
| 1 · Sewer feasibility | All 12 sewer routes lack invert levels. The off-site connection runs about 400 ft across adjoining land. The H4 lateral joins the collector 3.22 ft into the H5 gross polygon along the road. | Civil engineer and utility confirm the receiving invert, capacity, easement rights, pipe profiles, cover and crossings. The H4 tie is at local east −191.914 ft. The shared line is at −195.134 ft. Check both against the survey. |
| 1 · Drainage and access | Every trial pad is below the corresponding drive end. The approximately three-acre detention polygon gives an area only. No required or available storage is entered. | Obtain surveyed sections and soils information. Establish an outlet and overflow path, evaluate runoff and storage, and coordinate road grades, drive transitions and emergency access. Compare grading and foundation alternatives at H1 and H4 first. |
| 2 · Structure | The Modern Farmhouse and Cedar House porch beams have modeled runs of 55 ft and 41 ft. Intermediate support positions and clear spans remain unresolved. Both show 7.5 in of modeled space above the beam base along the axis. | Structural designer confirms framing direction, loads, sections, bearing, connections, posts, footings and soil capacity. Coordinate canopy geometry before ordering. The reported space is a geometric limit in the drawing, not a selected beam depth. |
| 2 · Building services | No project-specific load schedules or coordinated distribution drawings accompany the sample houses. | Obtain heating and cooling loads, ventilation design, panel and feeder schedules, water pressure and demand, sanitary profiles and equipment locations. Coordinate openings and routes with the structural design. Recheck source records after site or building edits. |

## Verification trail

The [Option 1 plan](https://bakerjamesfarm.com/development/sewer/) and [source KML](https://bakerjamesfarm.com/maps/sewer-plan.kml) supply the reference lines. The [gallery](https://bakerjamesfarm.com/developer/homes/) supplies the architectural character. The local project snapshot preserves the geometry used for these results. Run `node --test test/farm-access.test.mjs test/farm-grade.test.mjs` after the build to reproduce the software comparisons. Enter field data through [Project inputs](../OPERATIONS.md#record-project-inputs). A document comparison cannot establish the accuracy of the original.
