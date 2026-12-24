import { html, LitElement, nothing } from "lit";
import { ImportError } from "../export/import.ts";

export interface ImportSummary {
  added: number;
  updated: number;
  skipped: number;
  invalid: number;
}

/** Restores dreams from an export ZIP. Importing never deletes anything. */
export class JournalImport extends LitElement {
  static override properties = {
    importFile: { attribute: false },
    busy: { state: true },
    summary: { state: true },
    error: { state: true },
  };

  declare importFile: (file: File) => Promise<ImportSummary>;
  declare busy: boolean;
  declare summary: ImportSummary | undefined;
  declare error: string;

  constructor() {
    super();
    this.importFile = () => Promise.reject(new Error("Not wired"));
    this.busy = false;
    this.summary = undefined;
    this.error = "";
  }

  override render() {
    return html`
      <h2>Import</h2>
      <p>
        Stellt Träume aus einem Export wieder her, z. B. auf einem neuen Gerät.
        Vorhandene Träume werden nicht doppelt angelegt; von einem Traum, der
        schon da ist, gewinnt die neuere Fassung.
      </p>
      <form @submit=${this.#onSubmit}>
        <p>
          <label for="import-file">Export-Datei (ZIP)</label><br />
          <input
            id="import-file"
            name="file"
            type="file"
            accept=".zip,application/zip"
            required
          />
        </p>
        <button type="submit" aria-disabled=${String(this.busy)}>
          Importieren
        </button>
        <span role="status">
          ${this.busy ? "Wird importiert …" : summaryText(this.summary)}
        </span>
      </form>
      ${this.error ? html`<p role="alert">${this.error}</p>` : nothing}
    `;
  }

  async #onSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (this.busy) return;
    const form = event.currentTarget as HTMLFormElement;
    const file = (form.elements.namedItem("file") as HTMLInputElement)
      .files?.[0];
    if (!file) return;

    this.busy = true;
    this.error = "";
    this.summary = undefined;
    try {
      this.summary = await this.importFile(file);
      form.reset();
    } catch (error) {
      console.error("Import failed", error);
      this.error =
        error instanceof ImportError
          ? "Diese Datei ist kein nachtschrift-Export oder beschädigt. Es wurde nichts geändert."
          : "Der Import ist fehlgeschlagen. Es wurde nichts geändert.";
    } finally {
      this.busy = false;
    }
  }
}

export function summaryText(summary: ImportSummary | undefined): string {
  if (!summary) return "";
  const parts = [
    count(summary.added, "neu hinzugefügt"),
    count(summary.updated, "aktualisiert"),
    count(summary.skipped, "schon vorhanden"),
    count(summary.invalid, "fehlerhaft, nicht importiert"),
  ].filter(Boolean);
  return parts.length > 0
    ? `Import abgeschlossen: ${parts.join(", ")}.`
    : "Die Datei enthält keine Träume.";
}

function count(value: number, label: string): string {
  if (value === 0) return "";
  return `${value} ${value === 1 ? "Traum" : "Träume"} ${label}`;
}

customElements.define("journal-import", JournalImport);

declare global {
  interface HTMLElementTagNameMap {
    "journal-import": JournalImport;
  }
}
