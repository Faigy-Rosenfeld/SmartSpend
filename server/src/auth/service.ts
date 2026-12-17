import { ObjectId } from "mongodb";
import { AppError } from "../errors.js";
import type { PasswordService } from "./passwords.js";
import type { Clock, SessionService } from "./sessions.js";
import type { Client, Language, UserDocument } from "./store.js";
import type { UsersRepository } from "./users-repository.js";

export const DEFAULT_LANGUAGE: Language = "he";

export interface UserView {
  id: string;
  email: string;
  displayName: string | null;
  language: Language;
}

export interface AuthResult {
  token: string;
  user: UserView;
}

export interface RegisterInput {
  email: string;
  password: string;
  client: Client;
  displayName?: string;
  language?: Language;
}

export interface LoginInput {
  email: string;
  password: string;
  client: Client;
}

export interface ProfileChanges {
  displayName?: string | null;
  language?: Language;
}

export interface AuthService {
  register(input: RegisterInput): Promise<AuthResult>;
  login(input: LoginInput): Promise<AuthResult>;
  updateProfile(userId: ObjectId, changes: ProfileChanges): Promise<UserView>;
}

export const toUserView = (user: UserDocument): UserView => ({
  id: user._id.toHexString(),
  email: user.email,
  displayName: user.displayName,
  language: user.preferences.language,
});

const DUPLICATE_KEY_ERROR = 11000;

const isDuplicateKey = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  (error as { code?: unknown }).code === DUPLICATE_KEY_ERROR;

export interface AuthServiceDeps {
  users: UsersRepository;
  sessions: SessionService;
  passwords: PasswordService;
  clock: Clock;
}

export function createAuthService(deps: AuthServiceDeps): AuthService {
  const { users, sessions, passwords, clock } = deps;

  const startSession = async (user: UserDocument, client: Client): Promise<AuthResult> => ({
    token: await sessions.create(user._id, client),
    user: toUserView(user),
  });

  return {
    async register(input) {
      const now = clock();
      const user: UserDocument = {
        _id: new ObjectId(),
        email: input.email,
        passwordHash: await passwords.hash(input.password),
        displayName: input.displayName ?? null,
        preferences: { language: input.language ?? DEFAULT_LANGUAGE },
        createdAt: now,
        updatedAt: now,
      };
      try {
        await users.insert(user);
      } catch (error) {
        if (isDuplicateKey(error)) {
          throw new AppError({ status: 409, code: "EMAIL_ALREADY_REGISTERED" });
        }
        throw error;
      }
      return startSession(user, input.client);
    },

    async login(input) {
      const user = await users.findByEmail(input.email);
      const valid = await passwords.verify(user?.passwordHash, input.password);
      if (!user || !valid) throw new AppError({ status: 401, code: "AUTH_INVALID_CREDENTIALS" });
      return startSession(user, input.client);
    },

    async updateProfile(userId, changes) {
      const updated = await users.updateProfile(userId, { ...changes, updatedAt: clock() });
      if (!updated) throw new AppError({ status: 401, code: "AUTH_UNAUTHENTICATED" });
      return toUserView(updated);
    },
  };
}
