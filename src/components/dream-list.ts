import { html, LitElement } from "lit";
import { formatDuration } from "../recording/recording.ts";
import type { DreamEntry } from "../storage/db.ts";

const dateFormat = new Intl.DateTimeFormat("de-DE", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Recorded dreams, in the order given (newest first). */
export class DreamList extends LitElement {
  static override properties = {
    entries: { attribute: false },
  };

  declare entries: DreamEntry[];

  constructor() {
    super();
    this.entries = [];
  }

  override render() {
    if (this.entries.length === 0) {
      return html`<p>
        Noch keine Träume aufgenommen. Sprich deinen ersten Traum ein, solange
        die Erinnerung frisch ist.
      </p>`;
    }
    return html`
      <ol>
        ${this.entries.map(
          (entry) => html`
            <li>
              <time datetime=${entry.createdAt}
                >${dateFormat.format(new Date(entry.createdAt))}</time
              >
              ${
                entry.audio
                  ? html`· Dauer ${formatDuration(entry.audio.durationMs)}`
                  : ""
              }
            </li>
          `,
        )}
      </ol>
    `;
  }
}

customElements.define("dream-list", DreamList);

declare global {
  interface HTMLElementTagNameMap {
    "dream-list": DreamList;
  }
}
