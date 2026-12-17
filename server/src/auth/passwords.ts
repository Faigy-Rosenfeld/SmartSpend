import { argon2id, hash, verify } from "argon2";
import { COMMON_PASSWORDS } from "./common-passwords.js";

export const ARGON2_OPTIONS = {
  type: argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export type HashingOptions = Readonly<{
  type: typeof argon2id;
  memoryCost: number;
  timeCost: number;
  parallelism: number;
}>;

const DECOY_PASSWORD = "decoy-password-for-timing";

export interface PasswordService {
  hash(password: string): Promise<string>;
  verify(storedHash: string | undefined, password: string): Promise<boolean>;
}

const COMMON_SET: ReadonlySet<string> = new Set(COMMON_PASSWORDS);

export const isCommonPassword = (password: string): boolean =>
  COMMON_SET.has(password.toLowerCase());

export function createPasswordService(options: HashingOptions = ARGON2_OPTIONS): PasswordService {
  let decoyHash: Promise<string> | undefined;
  const decoy = (): Promise<string> => {
    const pending = hash(DECOY_PASSWORD, options);
    decoyHash = pending;
    pending.catch(() => {
      if (decoyHash === pending) decoyHash = undefined;
    });
    return pending;
  };
  void decoy();
  return {
    hash: (password) => hash(password, options),
    async verify(storedHash, password) {
      if (storedHash === undefined) {
        await verify(await (decoyHash ?? decoy()), password);
        return false;
      }
      return verify(storedHash, password);
    },
  };
}
