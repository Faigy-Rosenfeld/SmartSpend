import { useTranslation } from "react-i18next";
import styles from "./ImportScreen.module.css";

const STEPS = ["importStepSource", "importStepUpload", "importStepPreview"] as const;

export function Stepper({ current }: { current: number }) {
  const { t } = useTranslation();
  return (
    <ol className={styles.stepper} aria-label={t("importSteps")}>
      {STEPS.map((key, index) => (
        <li
          key={key}
          className={
            index === current ? styles.stepCurrent : index < current ? styles.stepDone : styles.step
          }
          aria-current={index === current ? "step" : undefined}
        >
          <span className={styles.stepNumber}>{index + 1}</span>
          {t(key)}
        </li>
      ))}
    </ol>
  );
}
