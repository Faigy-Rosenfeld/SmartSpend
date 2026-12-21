import { useState, type DragEvent } from "react";
import { useTranslation } from "react-i18next";
import { errorMessage } from "../api/client";
import { MAX_FILE_BYTES, useUploadImport, type ImportDetail } from "../api/imports";
import styles from "./ImportScreen.module.css";

interface Props {
  sourceId: string;
  onBack: () => void;
  onPreview: (detail: ImportDetail) => void;
}

export function UploadStep({ sourceId, onBack, onPreview }: Props) {
  const { t } = useTranslation();
  const upload = useUploadImport();
  const [tooLarge, setTooLarge] = useState(false);
  const [dragging, setDragging] = useState(false);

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

  function openPicker(event: { currentTarget: HTMLElement }) {
    event.currentTarget.querySelector("input")?.click();
  }

  const message = tooLarge
    ? t("importErrorFileTooLarge")
    : upload.error && errorMessage(upload.error);
  return (
    <section className={styles.card}>
      <button
        type="button"
        className={dragging ? styles.dropzoneActive : styles.dropzone}
        disabled={upload.isPending}
        onClick={openPicker}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
      >
        {upload.isPending ? t("importUploading") : t("importDropHint")}
        <input
          type="file"
          hidden
          aria-label={t("importPickFile")}
          accept=".xlsx,.xls"
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => {
            send(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </button>
      {upload.isPending && <p role="status">{t("importUploading")}</p>}
      {message && (
        <p role="alert" className={styles.error}>
          {message}
        </p>
      )}
      <button type="button" onClick={onBack} disabled={upload.isPending}>
        {t("backButton")}
      </button>
    </section>
  );
}
