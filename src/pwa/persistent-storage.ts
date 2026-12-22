type StorageManagerLike = Pick<StorageManager, "persisted" | "persist">;

/**
 * Asks the browser to keep the app's data (IndexedDB, caches) even when the
 * device runs low on storage. Installed PWAs on Android usually get it granted
 * without a prompt. Returns whether storage is persistent afterwards.
 */
export async function requestPersistentStorage(
  storage: StorageManagerLike | undefined,
): Promise<boolean> {
  if (!storage?.persist) return false;
  if (await storage.persisted()) return true;
  return storage.persist();
}
