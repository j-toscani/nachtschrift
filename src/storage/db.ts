import { type DBSchema, type IDBPDatabase, openDB } from "idb";
import type { Commonality } from "../ai/provider.ts";

export type TranscriptionStatus = "pending" | "running" | "done" | "failed";

export interface AudioInfo {
  mimeType: string;
  durationMs: number;
  size: number;
}

export interface DreamEntry {
  id: string;
  /** ISO 8601 timestamps. */
  createdAt: string;
  updatedAt: string;
  title: string;
  transcript: string;
  transcriptionStatus: TranscriptionStatus;
  labels: string[];
  summary: string;
  /** Metadata of the recording; the blob itself lives in the `audio` store. */
  audio: AudioInfo | null;
}

export interface AudioRecord {
  entryId: string;
  blob: Blob;
}

/** Settings of the OpenAI provider. */
export interface OpenAiSettings {
  apiKey: string;
  model: string;
}

/** When the user agreed to send dreams to the AI provider. */
export interface AiConsent {
  acceptedAt: string;
}

/**
 * Device settings, one record per key. Kept apart from the journal: they
 * (API keys!) are never exported.
 */
/** Which AI provider the user picked. */
export interface AiProviderChoice {
  name: "openai" | "chrome";
}

export interface SettingsValues {
  openai: OpenAiSettings;
  aiConsent: AiConsent;
  aiProvider: AiProviderChoice;
}

/** A saved result of finding commonalities across dreams. */
export interface Analysis {
  id: string;
  createdAt: string;
  /** The selected range (`YYYY-MM-DD`, "" = open) and the dreams sent. */
  from: string;
  to: string;
  entryIds: string[];
  commonalities: Commonality[];
}

export interface JournalSchema extends DBSchema {
  entries: {
    key: string;
    value: DreamEntry;
    indexes: { "by-createdAt": string };
  };
  // Audio blobs are kept apart from the entries, so listing entries never
  // loads megabytes of audio.
  audio: {
    key: string;
    value: AudioRecord;
  };
  settings: {
    key: keyof SettingsValues;
    value: SettingsValues[keyof SettingsValues];
  };
  analyses: {
    key: string;
    value: Analysis;
    indexes: { "by-createdAt": string };
  };
}

export type JournalDb = IDBPDatabase<JournalSchema>;

export const DB_NAME = "nachtschrift";

/**
 * Schema migrations, one per version. Never change a released migration:
 * add a new one and bump the version instead. Each runs at most once per
 * device, in order, inside the upgrade transaction.
 */
const migrations: ((db: JournalDb) => void)[] = [
  // Version 1: entries and their audio.
  (db) => {
    const entries = db.createObjectStore("entries", { keyPath: "id" });
    entries.createIndex("by-createdAt", "createdAt");
    db.createObjectStore("audio", { keyPath: "entryId" });
  },
  // Version 2: device settings (AI provider key and consent).
  (db) => {
    db.createObjectStore("settings");
  },
  // Version 3: saved analyses across dreams.
  (db) => {
    const analyses = db.createObjectStore("analyses", { keyPath: "id" });
    analyses.createIndex("by-createdAt", "createdAt");
  },
];

export const DB_VERSION = migrations.length;

export interface OpenOptions {
  /**
   * Another tab still runs an older version and holds the database open; the
   * upgrade waits until that tab closes or gives way.
   */
  onBlocked?: () => void;
  /**
   * A newer version (in another tab) wants to upgrade. The connection is
   * closed already; this tab must reload to keep working.
   */
  onVersionChange?: () => void;
}

export function openJournalDb(
  name = DB_NAME,
  { onBlocked, onVersionChange }: OpenOptions = {},
): Promise<JournalDb> {
  return openDB<JournalSchema>(name, DB_VERSION, {
    upgrade(db, oldVersion) {
      for (const migrate of migrations.slice(oldVersion)) migrate(db);
    },
    blocked() {
      onBlocked?.();
    },
    // Give way at once: a newer version must never wait for this tab.
    blocking(_currentVersion, _blockedVersion, event) {
      (event.target as IDBDatabase).close();
      onVersionChange?.();
    },
  });
}
