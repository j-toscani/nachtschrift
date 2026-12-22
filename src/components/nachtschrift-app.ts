import { html, LitElement, nothing } from "lit";
import type { RecordingResult } from "../recording/recorder.ts";
import {
  type DreamEntry,
  type JournalDb,
  openJournalDb,
} from "../storage/db.ts";
import { createEntryFromRecording, listEntries } from "../storage/journal.ts";
import { appVersion } from "../version.ts";
import "./dream-list.ts";
import "./dream-recorder.ts";

export class NachtschriftApp extends LitElement {
  static override properties = {
    entries: { state: true },
    loadError: { state: true },
  };

  declare entries: DreamEntry[] | undefined;
  declare loadError: string;

  #db: JournalDb | undefined;

  constructor() {
    super();
    this.entries = undefined;
    this.loadError = "";
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.#load();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#db?.close();
  }

  override render() {
    return html`
      <main>
        <h1>nachtschrift</h1>
        <p>Dein Traumjournal.</p>
        ${
          this.loadError
            ? html`<p role="alert">${this.loadError}</p>`
            : html`<dream-recorder .save=${this.#save}></dream-recorder>`
        }
        <h2>Deine Träume</h2>
        ${
          this.entries
            ? html`<dream-list .entries=${this.entries}></dream-list>`
            : this.loadError
              ? nothing
              : html`<p>Träume werden geladen …</p>`
        }
      </main>
      <footer>
        <small>Version ${appVersion}</small>
      </footer>
    `;
  }

  async #load() {
    try {
      this.#db = await openJournalDb();
      this.entries = await listEntries(this.#db);
    } catch (error) {
      console.error("Could not open the journal", error);
      this.loadError =
        "Das Traumjournal konnte nicht geöffnet werden. Im privaten Modus mancher Browser ist kein Speichern möglich.";
    }
  }

  // Arrow function: passed to <dream-recorder> as a property.
  #save = async (recording: RecordingResult): Promise<void> => {
    if (!this.#db) throw new Error("Journal is not open");
    const entry = await createEntryFromRecording(this.#db, recording);
    this.entries = [entry, ...(this.entries ?? [])];
  };
}

customElements.define("nachtschrift-app", NachtschriftApp);

declare global {
  interface HTMLElementTagNameMap {
    "nachtschrift-app": NachtschriftApp;
  }
}
