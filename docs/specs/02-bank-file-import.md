# Mini-Spec 02 — Bank Transaction File Import

## 1. Purpose

Allow users to upload exported bank transaction data and convert it into validated, normalized transaction records.

## 2. User Stories

- As a user, I want to upload a bank export instead of entering transactions manually.
- As a user, I want to know which rows were imported and which need correction.
- As a user, I want to avoid importing the same transactions multiple times.

## 3. Initial Scope

> **Slice 1 (ADR-0007):** the first supported file is the **Isracard Excel export**, uploaded as downloaded. CSV, other banks and card companies, and generic column mapping are added later as additional import adapters.

Start with CSV files.

Add XLSX support after testing representative bank export files.

PDF statement extraction is a separate future feature because bank layouts vary and OCR may introduce errors.

Direct bank API integrations are outside the scope of this feature.

## 4. Functional Requirements

- Users can upload files from either client:
  - **Android:** through the system file picker (Storage Access Framework).
  - **Web:** through a browser file input, with optional drag-and-drop.
- Both clients use the same upload endpoint and receive the same validation results, preview, and import summary.
- The backend validates file type, size, encoding, required columns, dates, and amounts.
- File extensions alone must not be trusted.
- The system maps bank-specific column names to a common transaction schema.
- Required fields include transaction date, description, and amount or a supported debit/credit representation.
- Currency is imported when available.
- The parser handles documented date formats, decimal separators, negative amounts, and empty rows.
- When column mapping is ambiguous, the user can review a preview before finalizing the import.
- The import summary includes total rows, accepted rows, rejected rows, and validation errors.
- Import jobs have explicit statuses and support safe retries.
- Duplicate-import prevention uses stable bank references when available and conservative matching otherwise.
- Similar transactions must not be silently deleted merely because they look alike.
- Raw files are deleted after processing unless an approved retention requirement exists.
- Import history and import statuses are shared: an import started on one client is visible on the other.
- During categorization, the backend applies the user's categorization rules (Mini-Spec 11) before AI, regardless of which client uploaded the file.

## 5. Normalized Transaction Fields

- `transactionDate`
- `description`
- `amount`
- `currency`
- `merchant`
- `sourceImportId`
- `category`
- `categorizationStatus`
- Optional bank transaction reference

The exact schema must be finalized during implementation.

## 6. Security and Privacy

- Enforce per-user upload limits and maximum file sizes.
- Parse files safely.
- Do not execute macros or treat file contents as trusted instructions.
- Restrict access to temporary files.
- Never expose another user's import job or transactions.
- Avoid logging full transaction descriptions or raw file content.

## 7. Acceptance Criteria

- A valid supported CSV file imports successfully.
- Invalid headers, malformed dates, invalid amounts, and oversized files produce clear errors.
- The user receives an import summary.
- Retrying an import does not create uncontrolled duplicates.
- Automated tests cover multiple supported date and amount formats.
- Partial failures are reported accurately.
- The same file produces the same result whether it is uploaded from Android or from the web.

## 8. Open Decisions

- Which bank-export templates will be supported first?
- What are the maximum file size and row count?
- Must users confirm a preview before importing?
- How will different currencies be handled?
- What happens when a file contains transactions from multiple accounts?