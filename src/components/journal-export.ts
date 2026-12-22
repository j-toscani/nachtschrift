import { html, LitElement, nothing, type PropertyValues } from "lit";
import type { DreamEntry } from "../storage/db.ts";
import { formatMegabytes } from "../transcription/status-text.ts";

/**
 * Exports the journal as a ZIP. Building and saving are two steps: the Web
 * Share API needs a fresh user gesture, which a long build would use up.
 */
export class JournalExport extends LitElement {
  static override properties = {
    entries: { attribute: false },
    createExport: { attribute: false },
    includeAudio: { state: true },
    busy: { state: true },
    file: { state: true },
    error: { state: true },
  };

  declare entries: readonly DreamEntry[];
  declare createExport: (includeAudio: boolean) => Promise<File>;
  declare includeAudio: boolean;
  declare busy: boolean;
  declare file: File | undefined;
  declare error: string;

  #fileUrl: string | undefined;

  constructor() {
    super();
    this.entries = [];
    this.createExport = () => Promise.reject(new Error("Not wired"));
    this.includeAudio = false;
    this.busy = false;
    this.file = undefined;
    this.error = "";
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#setFile(undefined);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    // A finished export no longer matches a changed journal.
    if (changed.has("entries") && changed.get("entries") !== undefined) {
      this.#setFile(undefined);
    }
  }

  override render() {
    const heading = html`<h2>Export</h2>`;
    if (this.entries.length === 0) {
      return html`${heading}
        <p>
          Sobald du Träume aufgenommen hast, kannst du sie hier exportieren.
        </p>`;
    }
    return html`
      ${heading}
      <p>
        Alle Träume als ZIP-Datei: eine lesbare Markdown-Datei pro Traum und
        eine <code>journal.json</code> zum Wiederherstellen. Einstellungen und
        API-Schlüssel werden nicht exportiert.
      </p>
      ${this.#renderAudioToggle()}
      <p>
        <button
          type="button"
          aria-disabled=${String(this.busy)}
          @click=${this.#onCreate}
        >
          Export erstellen
        </button>
        <span role="status">${this.busy ? "Export wird erstellt …" : ""}</span>
      </p>
      ${this.#renderFile()}
      ${this.error ? html`<p role="alert">${this.error}</p>` : nothing}
    `;
  }

  #renderAudioToggle() {
    const recordings = this.entries.filter((entry) => entry.audio);
    if (recordings.length === 0) return nothing;
    const size = recordings.reduce(
      (sum, entry) => sum + (entry.audio?.size ?? 0),
      0,
    );
    return html`<p>
      <label>
        <input
          type="checkbox"
          .checked=${this.includeAudio}
          @change=${this.#onAudioToggle}
        />
        Aufnahmen mitexportieren (${recordings.length}
        ${recordings.length === 1 ? "Aufnahme" : "Aufnahmen"},
        ${formatMegabytes(size)})
      </label>
    </p>`;
  }

  #renderFile() {
    if (!this.file || !this.#fileUrl) return nothing;
    return html`<p>
      <a href=${this.#fileUrl} download=${this.file.name}
        >${this.file.name} herunterladen</a
      >
      (${formatMegabytes(this.file.size)})
      ${
        canShare(this.file)
          ? html`<button type="button" @click=${this.#onShare}>Teilen</button>`
          : nothing
      }
    </p>`;
  }

  #onAudioToggle(event: Event) {
    this.includeAudio = (event.currentTarget as HTMLInputElement).checked;
    this.#setFile(undefined);
  }

  async #onCreate() {
    if (this.busy) return;
    this.busy = true;
    this.error = "";
    this.#setFile(undefined);
    try {
      this.#setFile(await this.createExport(this.includeAudio));
    } catch (error) {
      console.error("Export failed", error);
      this.error = "Der Export konnte nicht erstellt werden.";
    } finally {
      this.busy = false;
    }
  }

  async #onShare() {
    if (!this.file) return;
    try {
      await navigator.share({ files: [this.file] });
    } catch (error) {
      // Closing the share sheet is not an error.
      if (error instanceof DOMException && error.name === "AbortError") return;
      console.error("Sharing the export failed", error);
      this.error =
        "Teilen ist fehlgeschlagen. Lade die Datei stattdessen herunter.";
    }
  }

  #setFile(file: File | undefined) {
    if (this.#fileUrl) URL.revokeObjectURL(this.#fileUrl);
    this.#fileUrl = file ? URL.createObjectURL(file) : undefined;
    this.file = file;
  }
}

function canShare(file: File): boolean {
  return navigator.canShare?.({ files: [file] }) ?? false;
}

customElements.define("journal-export", JournalExport);

declare global {
  interface HTMLElementTagNameMap {
    "journal-export": JournalExport;
  }
}
