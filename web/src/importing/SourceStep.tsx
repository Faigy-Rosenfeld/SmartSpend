import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { errorMessage } from "../api/client";
import { useCreateSource, useImportSources } from "../api/imports";
import shared from "../shared.module.css";
import styles from "./ImportScreen.module.css";

const MAX_NAME_LENGTH = 40;

interface Props {
  sourceId: string | null;
  onSelect: (id: string) => void;
  onNext: () => void;
}

export function SourceStep({ sourceId, onSelect, onNext }: Props) {
  const { t } = useTranslation();
  const sources = useImportSources();
  const create = useCreateSource();
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed === "") return setNameError(t("importSourceNameRequired"));
    if (trimmed.length > MAX_NAME_LENGTH) return setNameError(t("importSourceNameTooLong"));
    setNameError(null);
    create.mutate(trimmed, {
      onSuccess: (created) => {
        setName("");
        onSelect(created.id);
      },
    });
  }

  const items = sources.data?.items ?? [];
  const failure = sources.error ?? create.error;
  const tooLong = nameError === t("importSourceNameTooLong");
  return (
    <section className={`${shared.card} ${styles.stack}`}>
      <h2 className={styles.sectionTitle}>{t("importSourcesTitle")}</h2>
      <p id="import-source-help" className={styles.hint}>
        {t("importSourceHelp")}
      </p>
      {sources.isLoading && <p role="status">{t("loading")}</p>}
      {sources.data && items.length === 0 && <p>{t("importNoSources")}</p>}
      {items.length > 0 && (
        <ul className={styles.list} aria-describedby="import-source-help">
          {items.map((source) => (
            <li key={source.id}>
              <label className={styles.option}>
                <input
                  type="radio"
                  name="source"
                  checked={source.id === sourceId}
                  onChange={() => onSelect(source.id)}
                />
                {source.name}
              </label>
            </li>
          ))}
        </ul>
      )}
      <form className={styles.form} onSubmit={submit} noValidate>
        <label htmlFor="import-source-name" className={styles.fieldLabel}>
          {t("importSourceNameLabel")}
        </label>
        <input
          id="import-source-name"
          className={styles.fieldInput}
          value={name}
          aria-describedby={
            tooLong ? "import-source-name-help import-source-name-error" : "import-source-name-help"
          }
          onChange={(event) => setName(event.target.value)}
        />
        <p id="import-source-name-help" className={`${styles.hint} ${styles.fieldHelp}`}>
          {t("importSourceNameHelp")}
        </p>
        <button type="submit" className={styles.createButton} disabled={create.isPending}>
          {t("importCreateSource")}
        </button>
      </form>
      {(nameError ?? failure) && (
        <p
          role="alert"
          id={tooLong ? "import-source-name-error" : undefined}
          className={shared.error}
        >
          {nameError ?? errorMessage(failure)}
        </p>
      )}
      {sourceId === null && (
        <p id="import-next-hint" className={styles.hint}>
          {t("importNextHint")}
        </p>
      )}
      <button
        type="button"
        className={`${shared.primary} ${styles.next}`}
        disabled={sourceId === null}
        aria-describedby={sourceId === null ? "import-next-hint" : undefined}
        onClick={onNext}
      >
        {t("importNextButton")}
      </button>
    </section>
  );
}
