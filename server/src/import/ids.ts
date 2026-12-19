import { ObjectId } from "mongodb";

const OBJECT_ID = /^[0-9a-f]{24}$/;

/** Strict 24-character lowercase hex id; anything else is "malformed" (a 404 for ids in this API). */
export const parseObjectId = (raw: string): ObjectId | undefined =>
  OBJECT_ID.test(raw) ? ObjectId.createFromHexString(raw) : undefined;
