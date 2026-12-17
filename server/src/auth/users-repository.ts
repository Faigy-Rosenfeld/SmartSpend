import type { ObjectId } from "mongodb";
import type { AuthStore, Language, UserDocument } from "./store.js";

export interface ProfileUpdate {
  displayName?: string | null;
  language?: Language;
  updatedAt: Date;
}

export interface UsersRepository {
  insert(user: UserDocument): Promise<void>;
  findByEmail(email: string): Promise<UserDocument | null>;
  findById(userId: ObjectId): Promise<UserDocument | null>;
  updateProfile(userId: ObjectId, update: ProfileUpdate): Promise<UserDocument | null>;
}

export function createUsersRepository(store: AuthStore): UsersRepository {
  return {
    async insert(user) {
      const { users } = await store.collections();
      await users.insertOne(user);
    },

    async findByEmail(email) {
      const { users } = await store.collections();
      return users.findOne({ email });
    },

    async findById(userId) {
      const { users } = await store.collections();
      return users.findOne({ _id: userId });
    },

    async updateProfile(userId, update) {
      const { users } = await store.collections();
      const { language, ...fields } = update;
      return users.findOneAndUpdate(
        { _id: userId },
        {
          $set: {
            ...fields,
            ...(language === undefined ? {} : { "preferences.language": language }),
          },
        },
        { returnDocument: "after" },
      );
    },
  };
}
