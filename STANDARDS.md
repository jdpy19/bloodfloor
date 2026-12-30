# From a decision to a test

Bloodfloor separates the **software baseline** from the **project basis**. The software baseline records why a control or behavior exists. The project basis identifies the rules, assumptions and evidence behind a particular design. Neither replaces an official determination by the authority having jurisdiction.

## Look up the basis

| Task | Command or location |
| --- | --- |
| Find the controls behind one file | `npm run standards -- server/access.mjs` |
| Inspect a decision and its tests | `npm run standards -- BF-DR` |
| Review the [Blood migration](docs/BLOOD.md) | `npm run standards -- BF-BLOOD` |
| Find decisions informed by a source | `npm run standards -- ISO-19650-4` |
| Read the entire software map as JSON | `npm run --silent standards -- --json` |
| Trace finding, document and review rules to Blood | `npm run standards -- engine/standards.blood` |
| Inspect a specific design | `node cli.mjs standards review house.json` |
| Find the origin of a drawing or review issue | Open **Standards** or **Review standards & evidence** in the studio, then search a source, check ID or phase. |
| Send an agent the governing inputs | Export **Agent input**. Review its contents before sharing. Compare the proposed changes and the updated findings before saving. |

The [software register](assurance/decisions.mjs) records the concern, choice, unresolved risk, standards and control identifiers, implementation files and verification paths. The [product register](domain/standards.json) records the publisher, edition, scope, evidence, limitations, implementation paths and tests for each reference. The [Blood rules](engine/standards.blood) select references, check links to current documents and group unresolved findings by milestone. The [host adapter](domain/standards.js) joins the returned IDs to the register for browsers, offline kits and agents. See [the practitioner guide](docs/PRODUCT-STANDARDS.md).

## Baseline and interpretation

- [ISO/IEC/IEEE 29148:2018](https://www.iso.org/standard/72089.html) informs requirements traceability. [ISO/IEC/IEEE 42010:2022](https://www.iso.org/standard/74393.html) informs the record of concerns and design choices. The repository selects its own record format.
- [ISO/IEC 25010:2023](https://www.iso.org/standard/25010) and [ISO/IEC/IEEE 29119-2:2021](https://www.iso.org/standard/79428.html) inform quality attributes and verification activities. The coverage threshold and test volumes are project decisions.
- [NIST SP 800-218](https://csrc.nist.gov/pubs/sp/800/218/final) informs development and verification. [SP 800-53 Rev. 5](https://csrc.nist.gov/pubs/sp/800/53/r5/upd1/final) provides security control identifiers. The recovery and access guides show how the controls are implemented and what operators must verify.
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/) informs browser checks. Automated tests only exercise selected states. Professional judgment, regulatory applicability, usability and accessibility require additional review.
- [ASTM D1586/D1586M](https://store.astm.org/d1586_d1586m-18e01.html) provides context for identifying a reported soil test. Bloodfloor cannot infer bearing capacity or recommend a foundation from the citation. [Indiana adoption information](https://www.in.gov/dhs/boards-and-commissions/fpbsc-rules/) and local authorities determine applicable requirements.

Public abstracts establish the subject and edition of restricted standards. A qualified reviewer must check the licensed normative text before asserting a clause-level requirement. These mappings express design rationale, with no ISO, IEEE, ASTM or NIST certification claim.

## Change control

For an implementation change, update the inventory and write a dated JSON array in [assurance/changes](assurance/changes). Each record names the decision, changed files, reason and tests already linked to that decision. Run the following from a Git checkout using the commit that precedes the change.

```sh
BLOODFLOOR_CHANGE_BASE="$(git merge-base HEAD origin/main)" npm run standards
npm run check
```

CI validates all source references and requires decision coverage of implementation paths. It requires new, dated records for implemented paths changed against the base and rejects edits or deletions of historical records. Add corrections in a new file such as `assurance/changes/2027-01-14-storage.json`. Dependency changes also require a BF-BUILD record, a clean install, integrity checks and a registry audit. Test-only changes remain subject to review. A maintainer must check the rationale, source accuracy and adequacy of the tests. The script cannot evaluate professional correctness.

When a standard changes, retain the old decision history in Git, verify the adopting authority and effective date, update the reference edition and model policy, and rerun comparisons against prior projects. Require a new review of records affected by changes. Never silently promote an older drawing to approved status.
