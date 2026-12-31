// Import adapter interface (S1-10, ADR-0007 §Parsing, ADR-0014). One adapter per bank-file template;
// the imports API (S1-11) calls adapters only through this interface and maps ImportFileError to
// the HTTP error envelope.

/** File-level rejection codes (ADR-0012, ADR-0021 §1). */
export type ImportFileErrorCode =
  | "IMPORT_UNSUPPORTED_TEMPLATE"
  | "IMPORT_FILE_UNREADABLE"
  | "IMPORT_MACRO_ENABLED_FILE"
  | "IMPORT_TOO_MANY_ROWS";

/** Row-level rejection reasons (ADR-0012, api/openapi.yaml RowReason). */
export type RowReason =
  | "ROW_INVALID_DATE"
  | "ROW_INVALID_AMOUNT"
  | "ROW_MISSING_FIELD"
  | "ROW_NON_ILS_CHARGE"
  | "ROW_INVALID_INSTALLMENT";

/** Carries only a code and a fixed message: never a library message, cell content or file name. */
export class ImportFileError extends Error {
  readonly code: ImportFileErrorCode;

  constructor(code: ImportFileErrorCode) {
    super("The import file was rejected.");
    this.name = "ImportFileError";
    this.code = code;
  }
}

/** One accepted row (ADR-0013, ADR-0018). Dates are `YYYY-MM-DD`; amounts are integer agorot. */
export interface ImportRow {
  /** 1-based worksheet row. */
  rowNumber: number;
  transactionDate: string;
  purchaseDate: string;
  description: string;
  amountMinor: number;
  currency: "ILS";
  reference?: string;
  originalAmountMinor?: number;
  originalCurrency?: string;
  installmentNumber: number | null;
  installmentCount: number | null;
}

/** A rejected row holds no cell content (AC-02.12, AC-02.17). */
export interface RejectedRow {
  rowNumber: number;
  reason: RowReason;
}

export interface ParseResult {
  /** The file's charge date, `YYYY-MM-DD`. */
  chargeDate: string;
  rows: ImportRow[];
  rejectedRows: RejectedRow[];
  counts: { totalRows: number; accepted: number; rejected: number };
}

export interface ImportAdapter {
  /** True when the bytes look like this adapter's template. Never throws. */
  detect(file: Buffer): boolean;
  /** Parses the file; throws ImportFileError when the whole file is rejected. */
  parse(file: Buffer): ParseResult;
}

/** An adapter's `parse` as the imports service calls it: the answer comes asynchronously. */
export type FileParser = (file: Buffer) => Promise<ParseResult>;
