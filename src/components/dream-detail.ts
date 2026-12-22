import { html, LitElement, nothing, type PropertyValues } from "lit";
import { entryHeadline, formatEntryDate } from "../journal/entry-text.ts";
import { formatDuration } from "../recording/recording.ts";
import type { DreamEntry } from "../storage/db.ts";
import type { EntryEdit } from "../storage/journal.ts";

/**
 * One dream: audio playback, editable title and transcript, labels, summary
 * and deletion. Persisting is done by the callbacks the app passes in.
 */
export class DreamDetail extends LitElement {
  static override properties = {
    entry: { attribute: false },
    audio: { attribute: false },
    saveEntry: { attribute: false },
    deleteEntry: { attribute: false },
    saveStatus: { state: true },
    error: { state: true },
  };

  declare entry: DreamEntry;
  declare audio: Blob | undefined;
  declare saveEntry: (edit: EntryEdit) => Promise<void>;
  declare deleteEntry: () => Promise<void>;
  declare saveStatus: string;
  declare error: string;

  #audioUrl: string | undefined;

  constructor() {
    super();
    this.audio = undefined;
    this.saveEntry = () => Promise.resolve();
    this.deleteEntry = () => Promise.resolve();
    this.saveStatus = "";
    this.error = "";
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#revokeAudioUrl();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (!changed.has("audio")) return;
    // Object URLs keep the blob in memory until revoked.
    this.#revokeAudioUrl();
    if (this.audio) this.#audioUrl = URL.createObjectURL(this.audio);
  }

  protected override firstUpdated(): void {
    // After navigating here, start reading (and tabbing) at the heading.
    this.renderRoot.querySelector<HTMLElement>("h2")?.focus();
  }

  override render() {
    const entry = this.entry;
    const date = formatEntryDate(entry);
    return html`
      <p><a href="/">← Alle Träume</a></p>
      <h2 tabindex="-1">${entryHeadline(entry) || date}</h2>
      <p>
        <time datetime=${entry.createdAt}>${date}</time>
        ${
          entry.audio
            ? html`· Dauer ${formatDuration(entry.audio.durationMs)}`
            : nothing
        }
      </p>

      ${
        this.#audioUrl
          ? html`<audio
              controls
              preload="metadata"
              src=${this.#audioUrl}
            ></audio>`
          : html`<p>Zu diesem Traum gibt es keine Aufnahme.</p>`
      }

      <form @submit=${this.#onSubmit}>
        <p>
          <label for="title">Titel</label><br />
          <input id="title" name="title" .value=${entry.title} />
        </p>
        <p>
          <label for="transcript">Transkript</label><br />
          <textarea
            id="transcript"
            name="transcript"
            rows="10"
            cols="60"
            .value=${entry.transcript}
          ></textarea>
          ${
            entry.transcript === "" && entry.transcriptionStatus === "pending"
              ? html`<br /><small>
                    Noch kein Transkript vorhanden. Du kannst den Traum hier
                    auch selbst aufschreiben.
                  </small>`
              : nothing
          }
        </p>
        <button type="submit">Speichern</button>
        <span role="status">${this.saveStatus}</span>
      </form>

      ${this.#renderLabels()} ${this.#renderSummary()}
      ${this.error ? html`<p role="alert">${this.error}</p>` : nothing}

      <p>
        <button type="button" @click=${this.#openDeleteDialog}>
          Traum löschen
        </button>
      </p>
      <dialog
        aria-labelledby="delete-question"
        @close=${this.#onDeleteDialogClose}
      >
        <form method="dialog">
          <p id="delete-question">
            Diesen Traum mit Aufnahme und Transkript endgültig löschen?
          </p>
          <button value="cancel" autofocus>Abbrechen</button>
          <button value="delete">Löschen</button>
        </form>
      </dialog>
    `;
  }

  #renderLabels() {
    if (this.entry.labels.length === 0) return nothing;
    return html`
      <h3>Labels</h3>
      <ul>
        ${this.entry.labels.map((label) => html`<li>${label}</li>`)}
      </ul>
    `;
  }

  #renderSummary() {
    if (!this.entry.summary) return nothing;
    return html`
      <h3>Zusammenfassung</h3>
      <p>${this.entry.summary}</p>
    `;
  }

  async #onSubmit(event: SubmitEvent) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const field = (name: string) =>
      (form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement)
        .value;
    this.error = "";
    this.saveStatus = "Wird gespeichert …";
    try {
      await this.saveEntry({
        title: field("title"),
        transcript: field("transcript"),
      });
    } catch (error) {
      console.error("Could not save entry", error);
      this.saveStatus = "";
      this.error = "Die Änderungen konnten nicht gespeichert werden.";
      return;
    }
    this.saveStatus = "Gespeichert.";
  }

  #openDeleteDialog() {
    this.renderRoot.querySelector("dialog")?.showModal();
  }

  async #onDeleteDialogClose(event: Event) {
    const dialog = event.currentTarget as HTMLDialogElement;
    if (dialog.returnValue !== "delete") return;
    dialog.returnValue = "";
    this.error = "";
    try {
      await this.deleteEntry();
    } catch (error) {
      console.error("Could not delete entry", error);
      this.error = "Der Traum konnte nicht gelöscht werden.";
    }
  }

  #revokeAudioUrl() {
    if (this.#audioUrl) URL.revokeObjectURL(this.#audioUrl);
    this.#audioUrl = undefined;
  }
}

customElements.define("dream-detail", DreamDetail);

declare global {
  interface HTMLElementTagNameMap {
    "dream-detail": DreamDetail;
  }
}
