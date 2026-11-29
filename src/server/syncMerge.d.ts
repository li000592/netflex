export const TOMBSTONE_TTL_MS: number;
export const MAX_SYNC_ITEMS: number;
export function itemStamp(item: unknown): number;
export function isTombstone(item: unknown): boolean;
export function mergeRecords<T extends { id?: string | number }>(
  a?: T[] | null,
  b?: T[] | null
): T[];
export function visibleRecords<T>(list?: T[] | null): T[];
export function pruneRecords<T>(list?: T[] | null, now?: number): T[];
export function sanitizeIncomingList(list: unknown): unknown[] | null;
