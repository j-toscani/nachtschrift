import type { DreamEntry, JournalDb } from "../storage/db.ts";
import { saveTranscript, setTranscriptionStatus } from "../storage/journal.ts";

export interface QueueOptions {
  db: JournalDb;
  /** Produces the transcript of an entry's recording. */
  transcribe: (
    entryId: string,
    onProgress: (fraction: number) => void,
  ) => Promise<string>;
  /** Called with every stored change of an entry. */
  onEntryChange: (entry: DreamEntry) => void;
  /** Progress of the running transcription; `undefined` when it ended. */
  onProgress: (entryId: string, fraction: number | undefined) => void;
}

/**
 * Transcribes entries one after another (one model, one job at a time). The
 * status lives in IndexedDB, so an interrupted run can be resumed later.
 */
export class TranscriptionQueue {
  #options: QueueOptions;
  #waiting: string[] = [];
  #draining: Promise<void> | undefined;

  constructor(options: QueueOptions) {
    this.#options = options;
  }

  enqueue(entryId: string): void {
    if (!this.#waiting.includes(entryId)) this.#waiting.push(entryId);
    this.#draining ??= this.#drain();
  }

  /** Resolves when every queued entry has been processed. */
  idle(): Promise<void> {
    return this.#draining ?? Promise.resolve();
  }

  async #drain() {
    for (let id = this.#waiting.shift(); id; id = this.#waiting.shift()) {
      await this.#process(id);
    }
    this.#draining = undefined;
  }

  async #process(entryId: string) {
    const { db, transcribe, onEntryChange, onProgress } = this.#options;

    const running = await setTranscriptionStatus(db, entryId, "running");
    if (!running) return; // deleted meanwhile
    onEntryChange(running);

    let transcript: string;
    try {
      transcript = await transcribe(entryId, (fraction) =>
        onProgress(entryId, fraction),
      );
    } catch (error) {
      console.error(`Transcription of ${entryId} failed`, error);
      onProgress(entryId, undefined);
      const failed = await setTranscriptionStatus(db, entryId, "failed");
      if (failed) onEntryChange(failed);
      return;
    }

    onProgress(entryId, undefined);
    const done = await saveTranscript(db, entryId, transcript);
    if (done) onEntryChange(done);
  }
}
