import { AppError, type ErrorDetail } from "../errors.js";
import { isCommonPassword } from "./passwords.js";

const hasValidEmailShape = (email: string): boolean => {
  const parts = email.split("@");
  const [local, domain] = parts;
  return parts.length === 2 && !!local && !!domain && domain.includes(".") && !/\s/.test(email);
};

export function checkRegistrationRules(input: { email: string; password: string }): void {
  const details: ErrorDetail[] = [];
  if (!hasValidEmailShape(input.email)) details.push({ field: "email", code: "INVALID_FORMAT" });
  if (isCommonPassword(input.password)) {
    details.push({ field: "password", code: "PASSWORD_TOO_COMMON" });
  }
  if (details.length > 0) throw new AppError({ status: 400, code: "VALIDATION_FAILED", details });
}
