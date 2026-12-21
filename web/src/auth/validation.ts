import i18n from "../i18n";

export type Field = "email" | "password" | "displayName";
export type Mode = "login" | "register";

const MESSAGE_KEYS: Record<string, string> = {
  "email:REQUIRED": "fieldEmailRequired",
  "email:INVALID_FORMAT": "fieldEmailInvalid",
  "email:TOO_LONG": "fieldEmailTooLong",
  "password:REQUIRED": "fieldPasswordRequired",
  "password:TOO_SHORT": "fieldPasswordTooShort",
  "password:TOO_LONG": "fieldPasswordTooLong",
  "password:PASSWORD_TOO_COMMON": "fieldPasswordTooCommon",
  "displayName:TOO_LONG": "fieldDisplayNameTooLong",
};

export function isField(value: string): value is Field {
  return value === "email" || value === "password" || value === "displayName";
}

// The Hebrew text for a server detail code on one field.
export function fieldMessage(field: Field, code: string): string {
  return i18n.t(MESSAGE_KEYS[`${field}:${code}`] ?? "fieldInvalid");
}

function emailCode(email: string): string | undefined {
  if (email === "") return "REQUIRED";
  if (email.length > 254) return "TOO_LONG";
  const parts = email.split("@");
  const [local, domain] = parts;
  if (parts.length !== 2 || !local || !domain?.includes(".") || /\s/.test(email)) {
    return "INVALID_FORMAT";
  }
  return undefined;
}

function passwordCode(password: string, mode: Mode): string | undefined {
  if (password === "") return "REQUIRED";
  if (mode === "login") return undefined;
  if (password.length < 10) return "TOO_SHORT";
  if (password.length > 128) return "TOO_LONG";
  return undefined;
}

// Early hints only; the server stays the authority (same rules as Android AuthValidation).
// Returns the message of every failing field; empty when the form can be sent.
export function validate(
  values: { email: string; password: string; displayName: string },
  mode: Mode,
): Partial<Record<Field, string>> {
  const codes: Partial<Record<Field, string | undefined>> = {
    email: emailCode(values.email.trim()),
    password: passwordCode(values.password, mode),
    displayName:
      mode === "register" && values.displayName.trim().length > 50 ? "TOO_LONG" : undefined,
  };
  const errors: Partial<Record<Field, string>> = {};
  for (const [field, code] of Object.entries(codes)) {
    if (code !== undefined && isField(field)) errors[field] = fieldMessage(field, code);
  }
  return errors;
}
