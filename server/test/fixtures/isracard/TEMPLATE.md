# Isracard Excel export — structure template (S1-01)

Status: Draft — written by Faigy (faigyrosenfeld) from one real Isracard Excel export, structure only.
ADR-0003: this file contains **no real data**. Every example value below is invented.
Source: Isracard website, "פירוט עסקאות" → Excel export (.xlsx), one card, one billing month.

---

## 1. File

| Item | Observed |
|------|----------|
| Format | `.xlsx`, one worksheet |
| File name pattern | `<last 4 card digits>_<MM>_<YYYY>.xlsx` (e.g. `0000_01_2000.xlsx`, invented). **The file name contains card digits**: never commit an export or a name like it. |
| Worksheet name | `פירוט עסקאות` |
| Used range | Columns A–H |
| Hidden rows/columns | None |
| Merged cells | Title (A2:B2), card line (A5:E5), cardholder line (A6:B6), section header (A9:H9), total label (B22:C22 in the sample), legal notes (A25:H25 in the sample) |
| Empty cells | Usually empty strings `""`, not truly empty. The parser must treat `""` and empty the same. |
| Text direction marks | The card line contains Unicode RTL embedding marks (U+202B … U+202C). Strip them before matching. |

## 2. Layout (top to bottom)

Row numbers are from the sample and **will move** when the number of transactions changes.
The parser must find blocks by their text, not by fixed row numbers.

| Row (sample) | Block | Cells | Example (invented) |
|---|---|---|---|
| 2 | Title | A2 `פירוט עסקאות`; C2 `<month name> <YYYY>` | `ינואר 2000` |
| 5 | Card line | A5 `<card product> - <card digits>` (positions only, see §5); H5 monthly total **as text** `₪ X,XXX.XX` | `₪ 1,234.56` |
| 6 | Cardholder / charge date | A6 `על שם <name>`; H6 `לחיוב ב-DD.MM` | `לחיוב ב-15.01` |
| 7 | Spacer | All cells `""` | — |
| 9 | Section header | A9 `עסקאות למועד חיוב` | — |
| 10 | Column header row | A10–H10, see §3 | — |
| 11 … N | Transaction rows | One row per transaction, contiguous, no blank rows between | see §4 |
| N+1 | Total row | B `סה"כ לחיוב החודש בכרטיס בש"ח`; E = total charged (number); F `₪` | `1234.56` |
| N+4 | Legal notes | One merged multi-line text cell starting `תנאים משפטיים` | — |

Parser rules:
- Header row = the row whose cells equal the eight header texts in §3.
- Transaction rows = every row after the header row until the row whose column B starts with `סה"כ`.
- The total row is **not** a transaction. **Decided in ADR-0021 §2, §3:** its E cell is the sum of column E of every transaction row whose E is an ILS number (F = `₪` and E converts to agorot by ADR-0018 §6), rejected rows included; a row whose E is not an ILS number (non-`₪` F, non-decimal text, empty) is left out. This is an assumption until S1-23 sees a real export with a rejected or non-ILS row. The parser does **not** check it in slice 1 (ADR-0021 §3); it only recognizes the total row to end the transaction rows.
- H5 is text with `₪` and a thousands comma; it is not needed for import.
- Domestic and foreign transactions are **in the same section**; there is no separate foreign section. A foreign transaction is marked only by column H = `אתר חו"ל`.
- Only one section (`עסקאות למועד חיוב`) appeared. **Open (to verify):** whether an export can contain more than one section (for example a second charge date), and whether a second section has its own charge-date line. Verified under follow-up card S1-23. Treat any second header row as a new section with the same columns. **Decided in ADR-0018 §2:** until a real multi-section export is seen, a file whose second section (a second header row) has a different charge date, or has no charge-date line of its own, is rejected as a whole with `IMPORT_FILE_UNREADABLE`.

## 3. Columns (header row)

| Col | Header text (exact) | Meaning | Cell type in sample | vs ADR-0007 |
|-----|---------------------|---------|---------------------|-------------|
| A | `תאריך רכישה` | Purchase date, `DD.MM.YY` (dots, two-digit year), e.g. `05.01.00` (invented) | **text** (not an Excel date cell) | confirmed |
| B | `שם בית עסק` | Merchant name, free text, may contain Latin, `*`, digits, `-`, `'` | text | confirmed |
| C | `סכום עסקה` | Transaction amount (full purchase amount) | number, format `#,##0.00` | confirmed |
| D | `מטבע עסקה` | Transaction currency | text, `₪` in all sample rows | confirmed |
| E | `סכום חיוב` | Charged amount (charged this month) | number, format `#,##0.00` | confirmed |
| F | `מטבע חיוב` | Charged currency | text, `₪` in all sample rows | confirmed |
| G | `מס' שובר` | Voucher number | **text** made of digits (9 digits in the sample). Keep as text; never convert to a number. | confirmed |
| H | `פירוט נוסף` | Extra details | text, often `""`; may contain a newline | confirmed |

Notes:
- Amount cells are real numbers. Whole amounts are stored as integers (`50`), others as decimals (`12.3`). The `₪` sign is **not** in the amount cell; the currency is in columns D and F.
- Currency is a symbol (`₪`), not an ISO code. Map `₪` → `ILS`. Other symbols were not observed (see §6, item 3). **Decided in ADR-0022 §1** (D and F trimmed, direction marks stripped, matched exactly): `₪` → `ILS`, `$` → `USD`, `€` → `EUR`; any other value is an unknown symbol. `$` and `€` are still assumed until S1-23.

## 3a. Sign convention (mapping to ADR-0006)

| In the file | Meaning | Stored by the app (ADR-0006) |
|-------------|---------|------------------------------|
| Positive amount in C/E | A charge (money spent) | **Negative** amount (spending) |
| Zero amount in E | Waived fee / fully discounted charge | Zero (integer `0`, never `-0`) — decided in ADR-0018 §4 (see §6.5) |
| Negative amount in C/E (assumed, not observed) | A refund / credit | **Positive** amount |

The parser flips the sign of every amount when it imports a row.

**B7 gate:** charges in the file match the expected sign (positive = charge). Refunds were not observed, so their sign is an assumption (see §6, item 2). Nothing here changes the sign rule, so no report to the owners is needed.

## 4. Row types observed

| Row type | How to recognise it | Example (invented) |
|----------|---------------------|--------------------|
| Regular purchase | C = E, D = F = `₪`, H = `""` | `חנות לדוגמה` · C `50` · E `50` · H `""` |
| Installment | E is a part of C; H = `תשלום N מתוך M`, the last one adds a second line `תשלום אחרון` (newline in the cell) | C `300` · E `100` · H `תשלום 3 מתוך 3\nתשלום אחרון` |
| Fee waived / discount | C > 0, E = `0`; H = `הנחה ₪X.XX ` (note the trailing space), where X.XX equals C | `<fee name>` · C `10.00` · E `0` · H `הנחה ₪10.00` |
| Foreign website | H = `אתר חו"ל`; D = F = `₪` in the sample (charged in shekels); merchant may start with a processor prefix such as `PAYPAL *` | `PAYPAL *EXAMPLESHOP` · H `אתר חו"ל` |
| Refund (credit) | **Not observed.** See §6, item 2. | — |

Important: the `הנחה` row is a **waived fee** (the card fee was charged at full price and discounted to zero in the same row). It is **not** a refund of an earlier purchase: there is no negative amount and no separate credit row.

## 5. Positions only (no values recorded)

| Item | Where it appears |
|------|------------------|
| Card digits | In the **file name** (first 4 characters) and in the card line A5. Not in any transaction row. |
| Cardholder name | A6, after `על שם`. |
| Voucher number | Column G, every transaction row. |
| Original currency | Column D (`מטבע עסקה`); original amount in column C. |
| Charged currency | Column F (`מטבע חיוב`); charged amount in column E. |

**Never stored:** card digits and the cardholder name are read past and never imported, stored or logged (ADR-0007 §Parsing). The file name is not stored either (ADR-0013).

## 6. Open items

1. **Purchase date (column A):** displayed as `DD.MM.YY`: day and month with leading zeros, dot separators, two-digit year (invented example: `05.01.00`). The cell type is **text**, not an Excel date cell (checked in the original export). The parser reads the text `DD.MM.YY` as day, month and year 20YY.
2. **Refunds:** not observed in any available export. **Assumption until a real refund is seen:** a refund is a row with a **negative** amount in C and E, in the same columns, dated with the refund's own date in **column A** (`תאריך רכישה`) (ADR-0016 §3). The parser treats a negative charged amount as a refund. Follow-up card S1-23 (PR #16): "Verify the refund row format when a real refund appears."
3. **Foreign currency:** all sample rows are in `₪`. When a purchase is charged in another currency, D/F probably show another symbol (`$`, `€`). Not observed; the format of a non-ILS charge row is an assumption, verified under S1-23. **Symbol table decided in ADR-0022 §1, still assumed until S1-23:** `₪` → `ILS`, `$` → `USD`, `€` → `EUR`. F not `₪` → `ROW_NON_ILS_CHARGE` (ADR-0022 §2); D = `$` or `€` on a `₪` row fills the original amount and currency (ADR-0022 §3); an unknown or empty D on a `₪` row keeps the row without original fields (ADR-0022 §4).
4. **Installments — decided in ADR-0018 §1–§3.** Import E (`סכום חיוב`, this month's charge), as in ADR-0007; each month's installment row is a separate transaction. Installment rows of one purchase share a voucher number, so the duplicate fingerprint is voucher **and** installment number (ADR-0018 §1). An installment row is dated with the file's charge date (H6 day and month, C2 year); the purchase date (column A) is stored as `purchaseDate` (ADR-0018 §2, §3).
5. **Waived-fee rows (E = 0) — decided in ADR-0018 §4.** Imported as a zero-amount transaction, so the row count matches the file and the user sees the waived fee.
6. **Amount precision — decided in ADR-0018 §6.** Amount cells are Excel decimal numbers (floating point); ADR-0006 forbids floating-point money math. Each amount cell is converted once, in the parser, to integer agorot by the rounding rule in ADR-0018 §6.
