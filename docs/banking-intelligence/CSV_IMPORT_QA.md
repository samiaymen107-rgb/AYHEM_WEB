# CSV import validation — manual QA

**Scope:** local browser demo only; synthetic data. No bank connector or production persistence.

## Duplicate policy
A candidate duplicate is an exact normalized match on:
- ISO date
- transaction type
- amount rounded to three decimal places
- trimmed, case-insensitive description
- trimmed, case-insensitive category

The preview labels candidates. Confirmation skips candidates by default. This is a convenience heuristic, not proof that two real-world transactions are identical; users must inspect the preview.

## Manual acceptance checks
1. Import `D17_CSV_QA_FIXTURE.csv`: preview contains valid sample rows.
2. Import the same file again: all rows are marked as duplicate candidates; confirmation adds zero rows.
3. Import a file with one changed amount: only the unchanged rows are candidates.
4. Import a file with a missing required header: import is rejected without changing the ledger.
5. Import a file with an invalid date, unsupported type, empty description, zero/negative amount, or malformed row width: import is rejected without changing the ledger.
6. Import a quoted description containing a comma and escaped quote: preview preserves the text.
7. Cancel the preview: no rows are added.
8. Confirm a valid preview: accepted rows appear once in the ledger and totals update.
9. Export CSV: headers and values are quoted and embedded quotes are escaped.
10. Verify all testing uses synthetic data only.

## Known limitations
- The duplicate heuristic may flag two legitimate repeated payments; inspect before relying on the result.
- The prototype is in-memory. Reloading the page resets the demo.
- No D17-specific export format has been observed because the D17 journal currently reports no history.
- Browser/device automation and edge-case execution are still required before calling this release-ready.
