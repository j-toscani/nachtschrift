import { html, LitElement, nothing, type PropertyValues } from "lit";
import { AI_ERROR_MESSAGES, AiError } from "../ai/provider.ts";
import {
  entryHeadline,
  formatEntryDate,
  formatLabels,
  parseLabels,
} from "../journal/entry-text.ts";
import { formatDuration } from "../recording/recording.ts";
import type { DreamEntry } from "../storage/db.ts";
import type { EntryEdit } from "../storage/journal.ts";
import { transcriptionStatusText } from "../transcription/status-text.ts";

/**
 * One dream: audio playback, editable title and transcript, transcription
 * status, labels, summary and deletion. Persisting is done by the callbacks the app passes in.
 */
export class DreamDetail extends LitElement {
  static override properties = {
    entry: { attribute: false },
    audio: { attribute: false },
    saveEntry: { attribute: false },
    deleteEntry: { attribute: false },
    progress: { attribute: false },
    canTranscribe: { attribute: false },
    retranscribe: { attribute: false },
    aiConfigured: { attribute: false },
    aiConsent: { attribute: false },
    acceptAiConsent: { attribute: false },
    runAi: { attribute: false },
    aiBusy: { state: true },
    aiError: { state: true },
    saveStatus: { state: true },
    error: { state: true },
  };

  declare entry: DreamEntry;
  declare audio: Blob | undefined;
  declare saveEntry: (edit: EntryEdit) => Promise<void>;
  declare deleteEntry: () => Promise<void>;
  /** Progress of a running transcription. */
  declare progress: number | undefined;
  /** Whether the transcription model is ready. */
  declare canTranscribe: boolean;
  declare retranscribe: () => Promise<void>;
  /** Whether an AI provider (API key) is set up. */
  declare aiConfigured: boolean;
  /** Whether the user agreed to send dreams to the AI provider. */
  declare aiConsent: boolean;
  declare acceptAiConsent: () => Promise<void>;
  /** Runs an AI task and stores its result with the entry. */
  declare runAi: (task: AiTask) => Promise<void>;
  declare aiBusy: AiTask | undefined;
  declare aiError: string;

  /** The AI task waiting for the consent dialog. */
  #pendingAiTask: AiTask | undefined;
  declare saveStatus: string;
  declare error: string;

  #audioUrl: string | undefined;

  constructor() {
    super();
    this.audio = undefined;
    this.saveEntry = () => Promise.resolve();
    this.deleteEntry = () => Promise.resolve();
    this.progress = undefined;
    this.canTranscribe = false;
    this.retranscribe = () => Promise.resolve();
    this.aiConfigured = false;
    this.aiConsent = false;
    this.acceptAiConsent = () => Promise.resolve();
    this.runAi = () => Promise.resolve();
    this.aiBusy = undefined;
    this.aiError = "";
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
            aria-describedby="transcript-status"
            ?disabled=${entry.transcriptionStatus === "running"}
            .value=${entry.transcript}
          ></textarea>
          <br />
          <small id="transcript-status" role="status">
            ${this.#transcriptStatus()}
          </small>
          ${this.#renderTranscribeButton()}
        </p>
        <p>
          <label for="labels">Labels</label><br />
          <input
            id="labels"
            name="labels"
            size="60"
            aria-describedby="labels-hint"
            .value=${formatLabels(entry.labels)}
          /><br />
          <small id="labels-hint">Durch Kommas getrennt.</small>
        </p>
        <p>
          <label for="summary">Zusammenfassung</label><br />
          <textarea
            id="summary"
            name="summary"
            rows="4"
            cols="60"
            .value=${entry.summary}
          ></textarea>
        </p>
        <button type="submit">Speichern</button>
        <span role="status">${this.saveStatus}</span>
      </form>
      ${this.error ? html`<p role="alert">${this.error}</p>` : nothing}
      ${this.#renderAi()}

      <p>
        <button type="button" @click=${this.#openDeleteDialog}>
          Traum löschen
        </button>
      </p>
      <dialog
        id="delete-dialog"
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
      <dialog
        id="retranscribe-dialog"
        aria-labelledby="retranscribe-question"
        @close=${this.#onRetranscribeDialogClose}
      >
        <form method="dialog">
          <p id="retranscribe-question">
            Neu transkribieren? Das aktuelle Transkript wird dabei ersetzt.
          </p>
          <button value="cancel" autofocus>Abbrechen</button>
          <button value="retranscribe">Neu transkribieren</button>
        </form>
      </dialog>
      <dialog
        id="ai-consent-dialog"
        aria-labelledby="ai-consent-heading"
        @close=${this.#onConsentDialogClose}
      >
        <form method="dialog">
          <h3 id="ai-consent-heading">Daten an OpenAI senden?</h3>
          <p>
            Für Labels und Zusammenfassungen werden Titel und Transkript des
            jeweiligen Traums an OpenAI (USA) gesendet. Die Aufnahme selbst
            bleibt auf dem Gerät. OpenAI verwendet Daten aus der API nach
            eigenen Angaben nicht zum Training.
          </p>
          <p>Du kannst die Zustimmung in den Einstellungen widerrufen.</p>
          <button value="cancel" autofocus>Abbrechen</button>
          <button value="accept">Zustimmen und senden</button>
        </form>
      </dialog>
    `;
  }

  #renderAi() {
    const busy = this.aiBusy !== undefined;
    let content;
    if (!this.aiConfigured) {
      content = html`<p>
        OpenAI kann Labels und eine Zusammenfassung vorschlagen. Dafür brauchst
        du einen eigenen API-Schlüssel:
        <a href="/settings">Einstellungen</a>.
      </p>`;
    } else if (this.entry.transcript.trim() === "") {
      content = html`<p>
        Sobald es ein Transkript gibt, kann OpenAI Labels und eine
        Zusammenfassung vorschlagen.
      </p>`;
    } else {
      content = html`
        <p>
          Die Vorschläge landen in den Feldern oben. Du kannst sie dort ändern
          oder löschen.
        </p>
        <button
          type="button"
          aria-disabled=${String(busy)}
          @click=${() => this.#onAiClick("label")}
        >
          Labels vorschlagen
        </button>
        <button
          type="button"
          aria-disabled=${String(busy)}
          @click=${() => this.#onAiClick("summarize")}
        >
          Zusammenfassen
        </button>
        <p role="status">${aiBusyText(this.aiBusy)}</p>
        ${this.aiError ? html`<p role="alert">${this.aiError}</p>` : nothing}
      `;
    }
    return html`
      <section aria-labelledby="ai-heading">
        <h3 id="ai-heading">KI-Vorschläge</h3>
        ${content}
      </section>
    `;
  }

  #onAiClick(task: AiTask) {
    if (this.aiBusy) return;
    if (this.aiConsent) {
      void this.#runAi(task);
      return;
    }
    this.#pendingAiTask = task;
    this.#dialog("ai-consent-dialog")?.showModal();
  }

  async #onConsentDialogClose(event: Event) {
    const dialog = event.currentTarget as HTMLDialogElement;
    const task = this.#pendingAiTask;
    this.#pendingAiTask = undefined;
    if (dialog.returnValue !== "accept" || !task) return;
    dialog.returnValue = "";
    try {
      await this.acceptAiConsent();
    } catch (error) {
      console.error("Could not store the consent", error);
      this.aiError = "Die Zustimmung konnte nicht gespeichert werden.";
      return;
    }
    await this.#runAi(task);
  }

  async #runAi(task: AiTask) {
    this.aiError = "";
    this.aiBusy = task;
    try {
      await this.runAi(task);
    } catch (error) {
      console.error(`AI task ${task} failed`, error);
      this.aiError =
        error instanceof AiError
          ? AI_ERROR_MESSAGES[error.kind]
          : AI_ERROR_MESSAGES.failed;
    } finally {
      this.aiBusy = undefined;
    }
  }

  #transcriptStatus(): string {
    const { transcript, transcriptionStatus } = this.entry;
    const status = transcriptionStatusText(transcriptionStatus, this.progress);
    const canWrite = transcript === "" && transcriptionStatus !== "running";
    const hint = canWrite
      ? "Du kannst den Traum hier auch selbst aufschreiben."
      : "";
    return [status, hint].filter(Boolean).join(". ");
  }

  #renderTranscribeButton() {
    const status = this.entry.transcriptionStatus;
    const finished = status === "done" || status === "failed";
    if (!this.canTranscribe || !this.entry.audio || !finished) return nothing;
    return html`<br /><button type="button" @click=${this.#onTranscribeClick}>
        ${status === "failed" ? "Erneut versuchen" : "Neu transkribieren"}
      </button>`;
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
        labels: parseLabels(field("labels")),
        summary: field("summary").trim(),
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
    this.#dialog("delete-dialog")?.showModal();
  }

  #onTranscribeClick() {
    // Replacing a transcript (maybe edited by hand) needs a confirmation.
    if (this.entry.transcript === "") {
      void this.#retranscribe();
      return;
    }
    this.#dialog("retranscribe-dialog")?.showModal();
  }

  #onRetranscribeDialogClose(event: Event) {
    const dialog = event.currentTarget as HTMLDialogElement;
    if (dialog.returnValue !== "retranscribe") return;
    dialog.returnValue = "";
    void this.#retranscribe();
  }

  async #retranscribe() {
    this.error = "";
    try {
      await this.retranscribe();
    } catch (error) {
      console.error("Could not start the transcription", error);
      this.error = "Die Transkription konnte nicht gestartet werden.";
    }
  }

  #dialog(id: string) {
    return this.renderRoot.querySelector<HTMLDialogElement>(`#${id}`);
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

export type AiTask = "label" | "summarize";

function aiBusyText(task: AiTask | undefined): string {
  if (task === "label") return "OpenAI schlägt Labels vor …";
  if (task === "summarize") return "OpenAI fasst zusammen …";
  return "";
}

customElements.define("dream-detail", DreamDetail);

declare global {
  interface HTMLElementTagNameMap {
    "dream-detail": DreamDetail;
  }
}
