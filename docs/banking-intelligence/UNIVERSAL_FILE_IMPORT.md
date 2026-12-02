# AYHEM — Universal Transaction File Import

**Status:** Local prototype feature on `feature/ayhem-banking-intelligence-mvp-v2`. No live bank connection and no server upload.

## Supported formats
- CSV with comma, semicolon, tab, or pipe separators; UTF-8 and UTF-8 BOM.
- Arabic, French, and English header aliases for date, description, type, category, amount, debit, credit, and currency.
- Dates: ISO `YYYY-MM-DD`, `DD/MM/YYYY`, `DD-MM-YYYY`, `DD.MM.YYYY`. Ambiguous day/month values default to day/month/year.
- Decimal comma/point, grouping separators, signed amounts, or separate Debit/Credit columns.
- Optional currency column; only TND is accepted. Other currencies are rejected, never silently combined.

## Workflow
1. Export a transaction file from the bank or wallet.
2. Select it in AYHEM; parsing runs locally in the browser.
3. Review the preview and duplicate warnings.
4. Confirm to append valid rows; duplicate candidates are skipped.
5. Export normalized AYHEM CSV or JSON backup.

No username, password, PIN, OTP, card number, or account number is needed. Redact personal identifiers before import where practical.

## Current limitations
- File import only; no open-banking API or direct bank connector.
- PDF, Excel, MT940, OFX, QIF, CAMT.053 and encrypted bank exports are not parsed yet.
- No currency conversion; import one currency per dataset.
- Ambiguous dates default to day/month/year.
- Duplicate matching is heuristic: date + type + amount (3 decimals) + description + category.
- Append-only; no account balance reconciliation or reversal matching yet.
- Browser and mobile acceptance tests are still required before production use.

## Normalized CSV example
```csv
date,description,type,category,amount
2026-11-03,Card purchase,expense,Shopping,18.500
2026-11-04,Incoming transfer,income,Transfer,120.000
```
