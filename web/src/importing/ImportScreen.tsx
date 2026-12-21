import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ImportDetail } from "../api/imports";
import { Shell } from "../layout/Shell";
import { ImportResult } from "./ImportResult";
import { PreviewStep } from "./PreviewStep";
import { SourceStep } from "./SourceStep";
import { Stepper } from "./Stepper";
import { UploadStep } from "./UploadStep";
import styles from "./ImportScreen.module.css";

export function ImportScreen() {
  const { t } = useTranslation();
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [detail, setDetail] = useState<ImportDetail | null>(null);
  const [result, setResult] = useState<ImportDetail | null>(null);
  const [cancelled, setCancelled] = useState(false);

  const step = detail ? 2 : uploading ? 1 : 0;
  const leavePreview = () => {
    setDetail(null);
    setUploading(false);
  };

  let body;
  if (result) {
    body = <ImportResult result={result} onAnother={() => setResult(null)} />;
  } else if (detail) {
    body = (
      <PreviewStep
        detail={detail}
        onConfirmed={(confirmed) => {
          leavePreview();
          setResult(confirmed);
        }}
        onCancelled={() => {
          leavePreview();
          setCancelled(true);
        }}
        onRestart={() => setDetail(null)}
      />
    );
  } else if (uploading && sourceId) {
    body = (
      <UploadStep sourceId={sourceId} onBack={() => setUploading(false)} onPreview={setDetail} />
    );
  } else {
    body = (
      <SourceStep
        sourceId={sourceId}
        onSelect={setSourceId}
        onNext={() => {
          setCancelled(false);
          setUploading(true);
        }}
      />
    );
  }

  return (
    <Shell title={t("importTitle")} back={{ to: "/dashboard", label: t("backButton") }}>
      <Stepper current={step} />
      {cancelled && !result && (
        <p role="status" className={styles.notice}>
          {t("importCancelled")}
        </p>
      )}
      {body}
    </Shell>
  );
}
