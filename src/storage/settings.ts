import type { JournalDb, SettingsValues } from "./db.ts";

export async function getSetting<K extends keyof SettingsValues>(
  db: JournalDb,
  key: K,
): Promise<SettingsValues[K] | undefined> {
  return (await db.get("settings", key)) as SettingsValues[K] | undefined;
}

export async function setSetting<K extends keyof SettingsValues>(
  db: JournalDb,
  key: K,
  value: SettingsValues[K],
): Promise<void> {
  await db.put("settings", value, key);
}

export async function removeSetting(
  db: JournalDb,
  key: keyof SettingsValues,
): Promise<void> {
  await db.delete("settings", key);
}
