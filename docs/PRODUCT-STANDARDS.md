# How to review a design against its sources

The [source register](../domain/standards.json) records each reference’s edition, publisher, scope, required evidence, limitations, workflow stages, implementation files and tests. [Blood](../engine/standards.blood) links each finding to the applicable comparison, project practice or outside review. The register has its own version. The project stores the design separately. A reference change cannot rewrite an old project or grant a construction release.

See [Codes and ordinances](REGULATIONS.md) for archived sources, jurisdiction filters and the private import process.

## Review a project

1. In **Project brief**, record the office that has jurisdiction. In **Code review**, select the scope and governing date. Confirm both with the office. A postal address alone is insufficient.
2. Open **Standards** in the sidebar or the project overview. Search for a check such as `IN-16`, a reference such as `R311`, an organization or a term such as *survey*. Filter by project stage. **Linked to open findings** selects sources attached to at least one result other than a pass.
3. Expand a reference. Read **Use**, **Limits** and **Evidence to obtain**. Open the publisher link and verify the edition and applicability. Follow the local amendments before applying the underlying model code. An unconfirmed profile, unknown mapping, missing measurement, stale reference or exception needs human review.
4. Retain dated documents with the project records and plan register. Keep the original signed source separately. Discard superseded working copies from field use. Recompute and compare after every material change.
5. Download **Full register** to retain the complete source index and finding states for this design. Filters affect only the view. The file contains the design identifier, selected jurisdiction, governing date and finding identifiers. Treat it as private project information.

For a mapped project, inspect `CODE-LOCAL` and each checklist action in **Code review**. The new office indexes use `CODE-INDEX-*` for document checks. Their traceability reference describes evidence management. Follow each action's source and locator for the substantive requirement. Confirm every overlapping authority, especially when the town and the building office differ.

For Noblesville or Hamilton County, search for `CODE-DOC-site` to find the site plan requirement. The result should link to `NOB-PERMIT` for Noblesville or `HAM-PERMIT` for Hamilton County. Check the PDF edition, sheet number and design identifier. The private packet omits missing, superseded and stale links. Each included PDF contains every page, even when several selected sheets share one file. Review the entire file before sharing.

A linked reference never turns a pass into a certification. No open findings in a source row can mean no linked automated test. Read the evidence request even when the count is zero.

## What a source means

| Label | How to use it |
| --- | --- |
| Authority | Verify jurisdiction, applicable documents and issue dates with the named authority. The [location review](REGULATIONS.md) identifies candidate references. Only a confirmed supported office consistent with the mapped site can supply its local checklist. Resolve missing or disputed jurisdictions manually. |
| Comparison | The software compares a limited set of modeled dimensions or reported values. Check the specific clause, material assumptions and exceptions. |
| Method | A calculation convention, reference method or unit basis. The user or responsible professional supplies the project inputs and acceptance criteria. |
| External review | Ask for a qualified determination. An example method or edition is relevant only if the project uses it. |
| Exchange | Confirm the expected schema, version, coordinate system and intended downstream use. Verify receipt in the target software. |
| Process | A practice used to organize requirements, revisions and evidence. The cited standard does not prescribe the program’s numerical limits or internal geometry checks. |

## Decisions by stage

| Stage | Questions for the responsible reviewer | Example register IDs |
| --- | --- | --- |
| Project brief | Who owns the requirements, which office has jurisdiction, and how will acceptance be documented? | IEEE-29148, IN-IRC, ISO-19650-2 |
| Survey & site | Which survey, plat, title documents and zoning decisions control? Are the coordinate system, foot definition, benchmark and setbacks verified? | IN-SURVEY, NIST-FOOT, RFC-7946 |
| Schematic design | Do finished dimensions, stair details and actual opening data support the selected room and egress assumptions? | IRC-2018, IN-STAIRS, ISO-129-1 |
| Engineering | What signed calculations support the loads, reactions, soil criterion, water, heating, electrical and drainage inputs? | ASCE-7, AWC-DA6, ASTM-D1586, ACCA-J, IN-TRADES, FHWA-HDS2 |
| Permitting | Is this the correct filing office? Are all required sheets, releases and common-plan disturbance decisions current? | NOB-PERMIT, HAM-PERMIT, IN-CSGP |
| Construction | Which revision is issued for work? Have changed conditions, field discrepancies and holds been addressed? | ISO-19650-2, ISO-19650-4, IN-GRADE |
| Inspections | Are each required release, correction and verified measurement on file? Is the inspection sequence current? | IN-STAIRS, NOB-INSPECT or HAM-PERMIT |
| Closeout | Have as-built information, operational records and actual occupancy authorization been independently confirmed? | ISO-19650-3, ISO-19650-4 |

## Examples of limited scope

- The [Indiana adoption circular](https://www.in.gov/dhs/files/Adoption-and-Implementation-of-2020-Indiana-Residential-Code.pdf) identifies the 2018 IRC model with state changes. The [adoption register](https://www.in.gov/dhs/boards-and-commissions/fpbsc-rules/) links the [Indiana administrative text](https://iar.iga.in.gov/code/2026/675/14) and [incorporated model text](https://codes.iccsafe.org/content/INRC2020P1). The [state amendment copy](https://clarkcounty.in.gov/images/2026/Planning/2020-Indiana-Residential-Code-Final-Rule.pdf#page=9) supplies the new straight-stair changes. Field uniformity, actual finished dimensions and exception review remain separate.
- The [survey comparison](https://www.law.cornell.edu/regulations/indiana/865-IAC-1-12-7) uses one reported point pair under a specific classification. An owner’s polygon cannot establish a monument, legal frontage or the uncertainty that governs a setback. Check site-specific zoning and any PUD separately.
- [ASTM D1586/D1586M](https://store.astm.org/d1586_d1586m-18e01.html) is a possible geotechnical test reference. The footing worksheet accepts an engineer’s gross soil pressure limit. Neither the software nor an agent may substitute a test blow count for that design criterion.
- [ISO 16739-1:2018](https://www.iso.org/standard/70303.html) documents an earlier IFC schema. The software’s template IFC export is conceptual. A valid file load alone cannot establish semantic completeness, engineering accuracy or conformity to the receiving team’s exchange requirements.

## Agent workflow

Use a trusted full JSON backup on the owner’s workstation.

```sh
node cli.mjs standards review house.json > trace.json
node cli.mjs standards review house.json --strict > strict-trace.json
```

Exit 0 means no failed comparison or unmapped finding in the default mode. Exit 1 indicates a failed comparison or an unmapped finding. Strict mode also returns 1 for any unresolved finding. Exit 2 signals invalid input, including a reduced agent packet. A raw backup defaults to the sample identifier and revision zero, so match the design digest and maintain the actual saved revision separately.

The same register appears under `standards` in **Agent input**, coordinated JSON reports, the MCP `coordination_review` response and CLI `release check`. Match `findings[].sources` to `sources[].id`. An agent should quote the reference ID, edition and specific finding, identify missing evidence, propose the smallest reversible change and await human review. Never infer site authority or uploaded evidence from a reduced packet. The local verifier recreates references from embedded software data. Supplied agent text cannot change that policy.

## Maintaining the register

Add a distinct reference ID for each new authority, method or exchange agreement. Verify its public source and edition. Document the admissible inputs, exclusions and evidence. Update the [finding rules](../engine/standards.blood), stage associations, implementation paths and tests. Check the register’s stage names against the [milestone list](../domain/stages.json). Confirm that an unknown finding remains in `unmapped` and that conflicting jurisdiction and office data cannot add a local inspection or occupancy reference. Include positive and negative boundaries and the manual fallback. Source links are retrieval aids and some publishers require licensed access.

Separate the source catalog review date from the governing date selected by the applicant. Do not advance the policy review window without checking adoption, revisions and effective dates. Revisit affected saved records and update the calculation policy and migration decision when a threshold or interpretation changes. The tests verify mappings, not adoption or independent professional conclusions.
