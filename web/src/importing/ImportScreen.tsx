import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { ImportDetail } from "../api/imports";
import dashboard from "../dashboard/DashboardScreen.module.css";
import { PreviewStep } from "./PreviewStep";
import { SourceStep } from "./SourceStep";
import { Stepper } from "./Stepper";
import { UploadStep } from "./UploadStep";
import styles from "./ImportScreen.module.css";

type Outcome = "cancelled" | "confirmed" | null;

export function ImportScreen() {
  const { t } = useTranslation();
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [detail, setDetail] = useState<ImportDetail | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);

  const step = detail ? 2 : uploading ? 1 : 0;
  const finish = (result: Exclude<Outcome, null>) => {
    setDetail(null);
    setUploading(false);
    setOutcome(result);
  };

  let body;
  if (detail) {
    body = (
      <PreviewStep
        detail={detail}
        onConfirmed={() => finish("confirmed")}
        onCancelled={() => finish("cancelled")}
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
          setOutcome(null);
          setUploading(true);
        }}
      />
    );
  }

  return (
    <main dir="rtl" className={dashboard.shell}>
      <header className={dashboard.topBar}>
        <div className={dashboard.topBarInner}>
          <span className={dashboard.wordmark}>{t("appName")}</span>
          <Link to="/dashboard">{t("backButton")}</Link>
        </div>
      </header>
      <div className={dashboard.page}>
        <h1 className={dashboard.title}>{t("importTitle")}</h1>
        <Stepper current={step} />
        {outcome && (
          <p role="status" className={styles.notice}>
            {t(outcome === "confirmed" ? "importCompleted" : "importCancelled")}
          </p>
        )}
        {body}
      </div>
    </main>
  );
}
