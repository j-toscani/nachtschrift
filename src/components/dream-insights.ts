import { html, LitElement, nothing } from "lit";
import {
  AI_ERROR_MESSAGES,
  AiError,
  type CommonalityKind,
} from "../ai/provider.ts";
import {
  dateFormat,
  dateTimeFormat,
  entryHeadline,
  formatEntryDate,
} from "../journal/entry-text.ts";
import {
  type DateRange,
  estimateTokens,
  LARGE_ANALYSIS_TOKENS,
  selectDreams,
} from "../insights/selection.ts";
import { entryPath, SETTINGS_PATH } from "../routing/routes.ts";
import type { Analysis, DreamEntry } from "../storage/db.ts";
import "./ai-consent-dialog.ts";

const KIND_LABELS: Record<CommonalityKind, string> = {
  theme: "Thema",
  person: "Person",
  place: "Ort",
  emotion: "Gefühl",
};

const numberFormat = new Intl.NumberFormat("de-DE");

/** Finds commonalities across dreams and lists the saved results. */
export class DreamInsights extends LitElement {
  static override properties = {
    entries: { attribute: false },
    analyses: { attribute: false },
    aiConfigured: { attribute: false },
    aiConsent: { attribute: false },
    aiName: { attribute: false },
    aiLocal: { attribute: false },
    acceptAiConsent: { attribute: false },
    analyze: { attribute: false },
    deleteAnalysis: { attribute: false },
    range: { state: true },
    busy: { state: true },
    error: { state: true },
  };

  declare entries: readonly DreamEntry[];
  declare analyses: readonly Analysis[];
  declare aiConfigured: boolean;
  declare aiConsent: boolean;
  /** The active provider as a sentence subject, e.g. "OpenAI". */
  declare aiName: string;
  /** Runs on the device: no cost, but a small context window. */
  declare aiLocal: boolean;
  declare acceptAiConsent: () => Promise<void>;
  /** Sends the dreams of the range and saves the result. */
  declare analyze: (range: DateRange) => Promise<void>;
  declare deleteAnalysis: (id: string) => Promise<void>;
  declare range: DateRange;
  declare busy: boolean;
  declare error: string;

  constructor() {
    super();
    this.entries = [];
    this.analyses = [];
    this.aiConfigured = false;
    this.aiConsent = false;
    this.aiName = "OpenAI";
    this.aiLocal = false;
    this.acceptAiConsent = () => Promise.resolve();
    this.analyze = () => Promise.resolve();
    this.deleteAnalysis = () => Promise.resolve();
    this.range = { from: "", to: "" };
    this.busy = false;
    this.error = "";
  }

  protected override firstUpdated(): void {
    this.renderRoot.querySelector<HTMLElement>("h2")?.focus();
  }

  override render() {
    return html`
      <h2 tabindex="-1">Gemeinsamkeiten</h2>
      <p>
        Eine KI sucht nach Themen, Personen, Orten und Gefühlen, die in mehreren
        Träumen wiederkehren. Die Ergebnisse werden auf diesem Gerät
        gespeichert.
      </p>
      ${
        this.aiConfigured
          ? this.#renderForm()
          : html`<p>
              Richte dafür einen KI-Anbieter ein:
              <a href=${SETTINGS_PATH}>Einstellungen</a>.
            </p>`
      }
      ${this.#renderAnalyses()}
      <ai-consent-dialog></ai-consent-dialog>
      <dialog
        id="large-dialog"
        aria-labelledby="large-question"
        @close=${this.#onLargeDialogClose}
      >
        <form method="dialog">
          <p id="large-question">
            Die Auswahl ist groß (ca. ${numberFormat.format(this.#tokens())}
            Token). ${this.#largeConsequence()} Trotzdem senden?
          </p>
          <button value="cancel" autofocus>Abbrechen</button>
          <button value="send">Senden</button>
        </form>
      </dialog>
    `;
  }

  #renderForm() {
    const dreams = selectDreams(this.entries, this.range);
    const tokens = estimateTokens(dreams);
    const large = tokens > LARGE_ANALYSIS_TOKENS;
    const enough = dreams.length >= 2;
    return html`
      <form @submit=${this.#onSubmit} @input=${this.#onRangeInput}>
        <p>
          <label for="from">Von</label>
          <input id="from" name="from" type="date" .value=${this.range.from} />
          <label for="to">bis</label>
          <input id="to" name="to" type="date" .value=${this.range.to} />
          <small>Leer lassen für alle Träume.</small>
        </p>
        <p id="selection" role="status">
          ${
            enough
              ? `${dreams.length} Träume mit Text, ca. ${numberFormat.format(tokens)} Token.`
              : "Für Gemeinsamkeiten braucht es mindestens zwei Träume mit Text in diesem Zeitraum."
          }
          ${
            large && enough
              ? html`<strong
                  >Große Auswahl. ${this.#largeConsequence()}</strong
                >`
              : nothing
          }
        </p>
        <button
          type="submit"
          aria-disabled=${String(this.busy || !enough)}
          aria-describedby="selection"
        >
          Gemeinsamkeiten finden
        </button>
        <span role="status">
          ${this.busy ? `${this.aiName} vergleicht die Träume …` : ""}
        </span>
      </form>
      ${this.error ? html`<p role="alert">${this.error}</p>` : nothing}
    `;
  }

  #renderAnalyses() {
    if (this.analyses.length === 0) return nothing;
    const entries = new Map(this.entries.map((entry) => [entry.id, entry]));
    return html`
      <h3>Ergebnisse</h3>
      ${this.analyses.map(
        (analysis) => html`
          <article aria-labelledby="analysis-${analysis.id}">
            <h4 id="analysis-${analysis.id}">
              Analyse vom ${dateTimeFormat.format(new Date(analysis.createdAt))}
            </h4>
            <p>
              ${analysis.entryIds.length} Träume${rangeText(analysis)}
              <button type="button" @click=${() => this.#onDelete(analysis.id)}>
                Ergebnis löschen
              </button>
            </p>
            ${
              analysis.commonalities.length === 0
                ? html`<p>Keine Gemeinsamkeiten gefunden.</p>`
                : html`<ul>
                    ${analysis.commonalities.map(
                      (commonality) => html`
                        <li>
                          <strong>${commonality.name}</strong>
                          (${KIND_LABELS[commonality.kind]}):
                          ${commonality.description}
                          <ul>
                            ${commonality.entryIds.map((id) =>
                              dreamLink(id, entries.get(id)),
                            )}
                          </ul>
                        </li>
                      `,
                    )}
                  </ul>`
            }
          </article>
        `,
      )}
    `;
  }

  #largeConsequence(): string {
    return this.aiLocal
      ? "Für die lokale KI ist das vermutlich zu viel; wähle besser einen kürzeren Zeitraum."
      : "Die Analyse dauert länger und kostet mehr als üblich.";
  }

  #tokens(): number {
    return estimateTokens(selectDreams(this.entries, this.range));
  }

  #onRangeInput(event: Event) {
    const form = event.currentTarget as HTMLFormElement;
    const field = (name: string) =>
      (form.elements.namedItem(name) as HTMLInputElement).value;
    this.range = { from: field("from"), to: field("to") };
  }

  async #onSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (this.busy) return;
    if (selectDreams(this.entries, this.range).length < 2) return;
    if (!(await this.#ensureConsent())) return;
    if (this.#tokens() > LARGE_ANALYSIS_TOKENS) {
      this.renderRoot
        .querySelector<HTMLDialogElement>("#large-dialog")
        ?.showModal();
      return;
    }
    await this.#run();
  }

  async #onLargeDialogClose(event: Event) {
    const dialog = event.currentTarget as HTMLDialogElement;
    if (dialog.returnValue !== "send") return;
    dialog.returnValue = "";
    await this.#run();
  }

  async #ensureConsent(): Promise<boolean> {
    if (this.aiConsent) return true;
    const dialog = this.renderRoot.querySelector("ai-consent-dialog");
    if (!(await dialog?.ask())) return false;
    try {
      await this.acceptAiConsent();
    } catch (error) {
      console.error("Could not store the consent", error);
      this.error = "Die Zustimmung konnte nicht gespeichert werden.";
      return false;
    }
    return true;
  }

  async #run() {
    this.error = "";
    this.busy = true;
    try {
      await this.analyze(this.range);
    } catch (error) {
      console.error("Finding commonalities failed", error);
      this.error =
        error instanceof AiError
          ? AI_ERROR_MESSAGES[error.kind]
          : AI_ERROR_MESSAGES.failed;
    } finally {
      this.busy = false;
    }
  }

  async #onDelete(id: string) {
    try {
      await this.deleteAnalysis(id);
    } catch (error) {
      console.error("Could not delete the analysis", error);
      this.error = "Das Ergebnis konnte nicht gelöscht werden.";
    }
  }
}

function rangeText({ from, to }: Pick<Analysis, "from" | "to">): string {
  const day = (value: string) =>
    dateFormat.format(new Date(`${value}T00:00:00`));
  if (from && to) return ` vom ${day(from)} bis ${day(to)}`;
  if (from) return ` ab ${day(from)}`;
  if (to) return ` bis ${day(to)}`;
  return "";
}

function dreamLink(id: string, entry: DreamEntry | undefined) {
  if (!entry) return html`<li>Gelöschter Traum</li>`;
  const label = entryHeadline(entry) || formatEntryDate(entry);
  return html`<li>
    <a href=${entryPath(id)}>${label}</a>
    <small>${dateFormat.format(new Date(entry.createdAt))}</small>
  </li>`;
}

customElements.define("dream-insights", DreamInsights);

declare global {
  interface HTMLElementTagNameMap {
    "dream-insights": DreamInsights;
  }
}
