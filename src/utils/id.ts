import { nanoid } from "nanoid";

/** Short unique id for entities (patterns, clips, tracks, notes, instruments). */
export function id(): string {
  return nanoid(10);
}
