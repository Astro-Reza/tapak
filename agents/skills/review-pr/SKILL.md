---
name: review-pr
description: Verify a pull request in this repo against its stated goal and the repo's invariants before human review.
---

# Review a pull request

1. Read the PR description. State the goal and the claimed root cause in one sentence each. If either is missing or vague, stop and report that.
2. Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `cd backend && python -m pytest`. Report any failure verbatim; do not skip or edit a failing test.
3. Check that the change fixes the cause the description names, not a symptom. Reject added timers, sleeps, retries, polling, swallowed errors and special cases that hide a failure.
4. Check that every property the change touches still holds: engine routes stay under the slope limit, oxygen, time, distance and dose only grow along a route, cost weights sum to one, plans round-trip through encode and decode. `src/engine/invariants.test.mjs` covers these; extend it when the change adds a new one.
5. Check that the PR added the gate that would have caught the problem: a lint rule, a type constraint, or a test that fails without the fix. If it only added prose, say which mechanical option was possible.
6. Check scope: one concern per PR, no unrelated edits, no new dependency without a reason in the description, no new markdown file, no comments in code.
7. Report: goal understood (yes or no), gates that passed, findings ordered by severity, and what you did not verify.
