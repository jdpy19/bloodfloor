# Bloodfloor engineering practice

1. Before editing a feature, run `npm run standards -- path/to/module`. Read the decision, its control or standard, the evidence and the residual risk. For a design check, consult `domain/standards.js` and the actual adopting authority. Check the date, exceptions, scope, local amendments and units.
2. State the requirement and its acceptance case. Use a specific adopted rule for a legal limit. Use engineering, survey and test standards only in their actual scope. Separate the publisher's requirement, a local implementation choice and an assumption that needs review.
3. Update the decision inventory in `assurance/decisions.mjs` and relevant source entries. For a change to implementation, add a record under `assurance/changes/` with the affected paths, decision ID, reason and matching tests. Preserve records from earlier releases. Co-locate a short reference in code for non-obvious units, limits, failure behavior and access boundaries.
4. Add boundary, failure and regression tests. Keep unknowns visible. No path may infer approval from a file upload, an AI suggestion, a passing comparison or a software gate. Preserve previously saved records and avoid logging documents, tokens or user data.
5. Run `npm run check`. Run the browser, interchange and ClamD checks where available. Verify the diff against the base commit as described in [STANDARDS.md](STANDARDS.md). For a security or building-rule change, arrange independent review of the assumptions before deployment or field reliance.

Use the project standards profile for all decisions. A source URL, passing test or control label alone is insufficient evidence of compliance. Escalate unresolved issues and preserve the more restrictive release state.
