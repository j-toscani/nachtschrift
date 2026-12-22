import { html, LitElement, nothing } from "lit";
import { entryHeadline, formatEntryDate } from "../journal/entry-text.ts";
import { formatDuration } from "../recording/recording.ts";
import { entryPath } from "../routing/routes.ts";
import { transcriptionStatusText } from "../transcription/status-text.ts";
import type { DreamEntry } from "../storage/db.ts";

/** Recorded dreams as links to their detail view, in the order given. */
export class DreamList extends LitElement {
  static override properties = {
    entries: { attribute: false },
    progress: { attribute: false },
  };

  declare entries: DreamEntry[];
  /** Progress of running transcriptions by entry id. */
  declare progress: ReadonlyMap<string, number>;

  constructor() {
    super();
    this.entries = [];
    this.progress = new Map();
  }

  override render() {
    if (this.entries.length === 0) {
      return html`<p>
        Noch keine Träume aufgenommen. Sprich deinen ersten Traum ein, solange
        die Erinnerung frisch ist.
      </p>`;
    }
    return html`<ol>
      ${this.entries.map((entry) => this.#renderEntry(entry))}
    </ol>`;
  }

  #renderEntry(entry: DreamEntry) {
    const headline = entryHeadline(entry);
    const date = formatEntryDate(entry);
    const status = transcriptionStatusText(
      entry.transcriptionStatus,
      this.progress.get(entry.id),
    );
    return html`
      <li>
        <a href=${entryPath(entry.id)}>${headline || date}</a>
        <br />
        <small>
          ${headline ? html`<time datetime=${entry.createdAt}>${date}</time>` : nothing}
          ${
            entry.audio
              ? html`${headline ? "· " : ""}Dauer
                ${formatDuration(entry.audio.durationMs)}`
              : nothing
          }
          ${entry.labels.length > 0 ? html`· ${entry.labels.join(", ")}` : nothing}
          ${status ? html`· ${status}` : nothing}
        </small>
      </li>
    `;
  }
}

customElements.define("dream-list", DreamList);

declare global {
  interface HTMLElementTagNameMap {
    "dream-list": DreamList;
  }
}
