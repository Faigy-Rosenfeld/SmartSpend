import { useRef, useState, type DragEvent } from "react";
import { useTranslation } from "react-i18next";
import { ApiError, errorMessage } from "../api/client";
import { UploadIcon } from "../icons";
import i18n from "../i18n";
import { MAX_FILE_BYTES, useUploadImport, type ImportDetail } from "../api/imports";
import shared from "../shared.module.css";
import styles from "./ImportScreen.module.css";

interface Props {
  sourceId: string;
  onBack: () => void;
  onPreview: (detail: ImportDetail) => void;
}

function uploadErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === "RATE_LIMITED") {
    return error.retryAfterSeconds === undefined
      ? i18n.t("importErrorRateLimited")
      : i18n.t("importErrorRateLimitedSeconds", { seconds: error.retryAfterSeconds });
  }
  return errorMessage(error);
}

export function UploadStep({ sourceId, onBack, onPreview }: Props) {
  const { t } = useTranslation();
  const upload = useUploadImport();
  const [tooLarge, setTooLarge] = useState(false);
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  function send(file: File | undefined) {
    if (file === undefined) return;
    setTooLarge(file.size > MAX_FILE_BYTES);
    if (file.size > MAX_FILE_BYTES) return;
    upload.mutate({ file, sourceId }, { onSuccess: onPreview });
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    send(event.dataTransfer.files[0]);
  }

  const message = tooLarge
    ? t("importErrorFileTooLarge")
    : upload.error && uploadErrorMessage(upload.error);
  return (
    <section className={`${shared.card} ${styles.stack}`}>
      <button
        type="button"
        className={dragging ? styles.dropzoneActive : styles.dropzone}
        disabled={upload.isPending}
        onClick={() => picker.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
      >
        <UploadIcon />
        {t("importDropHint")}
      </button>
      <input
        ref={picker}
        type="file"
        hidden
        aria-label={t("importPickFile")}
        accept=".xlsx,.xls"
        onChange={(event) => {
          send(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      {upload.isPending && <p role="status">{t("importUploading")}</p>}
      {message && (
        <p role="alert" className={shared.error}>
          {message}
        </p>
      )}
      <button type="button" onClick={onBack} disabled={upload.isPending}>
        {t("backButton")}
      </button>
    </section>
  );
}
