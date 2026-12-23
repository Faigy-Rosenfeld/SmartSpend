import { useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ApiError, errorMessage, request } from "../api/client";
import { LogoIcon } from "../icons";
import { useSession } from "../session";
import styles from "./AuthForm.module.css";
import { fieldMessage, isField, validate, type Field, type Mode } from "./validation";

type Errors = Partial<Record<Field, string>>;

function PasswordField(props: {
  autoComplete: string;
  value: string;
  error?: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <div className={styles.field}>
      <label htmlFor="password">{t("passwordLabel")}</label>
      <div className={styles.inputWrap}>
        <input
          id="password"
          type={visible ? "text" : "password"}
          autoComplete={props.autoComplete}
          value={props.value}
          disabled={props.disabled}
          aria-invalid={props.error !== undefined}
          aria-describedby={props.error === undefined ? undefined : "password-error"}
          onChange={(event) => props.onChange(event.target.value)}
        />
        <button
          type="button"
          className={styles.toggle}
          disabled={props.disabled}
          aria-label={t(visible ? "hidePasswordLabel" : "showPasswordLabel")}
          onClick={() => setVisible(!visible)}
        >
          {t(visible ? "hidePasswordText" : "showPasswordText")}
        </button>
      </div>
      {props.error !== undefined && (
        <p id="password-error" className={styles.error}>
          {props.error}
        </p>
      )}
    </div>
  );
}

// Login and register are the same form; register adds the optional display name (like Android).
export function AuthForm({ mode }: { mode: Mode }) {
  const { t } = useTranslation();
  const { notice, signIn, clearNotice } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const register = mode === "register";

  function showFailure(error: unknown) {
    const next: Errors = {};
    if (error instanceof ApiError && error.code === "EMAIL_ALREADY_REGISTERED") {
      next.email = errorMessage(error);
    } else if (error instanceof ApiError && error.code === "VALIDATION_FAILED") {
      for (const { field, code } of error.details) {
        if (isField(field) && next[field] === undefined) next[field] = fieldMessage(field, code);
      }
    }
    setErrors(next);
    setFormError(Object.keys(next).length > 0 ? null : errorMessage(error));
  }

  async function submit(event: FormEvent) {
    event.preventDefault(); // a password must never end up in the URL
    if (busy.current) return;
    clearNotice();
    const found = validate({ email, password, displayName }, mode);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;

    busy.current = true;
    setPending(true);
    const name = displayName.trim();
    const body = {
      email: email.trim(),
      password,
      client: "web",
      ...(register && name !== "" ? { displayName: name } : {}),
    };
    try {
      const result = await request<{ token?: unknown } | undefined>(
        "POST",
        register ? "/auth/register" : "/auth/login",
        body,
      );
      if (typeof result?.token !== "string" || result.token === "") {
        throw new ApiError(200, "GENERIC", [], "No token in the response");
      }
      signIn(result.token);
    } catch (error) {
      showFailure(error);
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.panel}>
        <div className={styles.logo}>
          <LogoIcon />
        </div>
        <div className={styles.brandText}>
          <p className={styles.wordmark}>{t("appName")}</p>
          <p className={styles.subtitle}>{t("authSubtitle")}</p>
        </div>
      </div>
      <div className={styles.card}>
        <h1 className={styles.title}>{t(register ? "registerTitle" : "loginTitle")}</h1>
        {notice !== null && (
          <p role="status" className={styles.notice}>
            {t(notice)}
          </p>
        )}
        <form className={styles.form} onSubmit={(event) => void submit(event)} noValidate>
          <div className={styles.field}>
            <label htmlFor="email">{t("emailLabel")}</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              disabled={pending}
              aria-invalid={errors.email !== undefined}
              aria-describedby={errors.email === undefined ? undefined : "email-error"}
              onChange={(event) => setEmail(event.target.value)}
            />
            {errors.email !== undefined && (
              <p id="email-error" className={styles.error}>
                {errors.email}
              </p>
            )}
          </div>
          <PasswordField
            autoComplete={register ? "new-password" : "current-password"}
            value={password}
            error={errors.password}
            disabled={pending}
            onChange={setPassword}
          />
          {register && (
            <div className={styles.field}>
              <label htmlFor="displayName">{t("displayNameLabel")}</label>
              <input
                id="displayName"
                type="text"
                autoComplete="nickname"
                value={displayName}
                disabled={pending}
                aria-invalid={errors.displayName !== undefined}
                aria-describedby={
                  errors.displayName === undefined ? undefined : "displayName-error"
                }
                onChange={(event) => setDisplayName(event.target.value)}
              />
              {errors.displayName !== undefined && (
                <p id="displayName-error" className={styles.error}>
                  {errors.displayName}
                </p>
              )}
            </div>
          )}
          {formError !== null && (
            <p role="alert" className={styles.error}>
              {formError}
            </p>
          )}
          {pending && (
            <p role="status" className={styles.pending}>
              {t("loading")}
            </p>
          )}
          <button type="submit" className={styles.submit} disabled={pending}>
            {t(register ? "registerButton" : "loginButton")}
          </button>
        </form>
        <Link className={styles.switch} to={register ? "/login" : "/register"}>
          {t(register ? "goToLogin" : "goToRegister")}
        </Link>
      </div>
    </main>
  );
}
