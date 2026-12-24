import { html, LitElement } from "lit";
import {
  type ActiveAi,
  activeAi,
  aiName,
  needsConsent,
} from "../ai/active-provider.ts";
import {
  ChromeAiProvider,
  chromeAiAvailability,
  downloadChromeAi,
  type LanguageModelAvailability,
} from "../ai/chrome.ts";
import { OpenAiProvider } from "../ai/openai.ts";
import type { AiProvider } from "../ai/provider.ts";
import { buildExport, exportFileName } from "../export/export.ts";
import { parseImport } from "../export/import.ts";
import { entryHeadline, formatEntryDate } from "../journal/entry-text.ts";
import type { RecordingResult } from "../recording/recorder.ts";
import {
  isRoutableClick,
  parseRoute,
  type Route,
  INSIGHTS_PATH,
  SETTINGS_PATH,
} from "../routing/routes.ts";
import {
  type AiConsent,
  type AiProviderChoice,
  type Analysis,
  type DreamEntry,
  type JournalDb,
  type OpenAiSettings,
  openJournalDb,
} from "../storage/db.ts";
import {
  createEntryFromRecording,
  deleteEntry,
  type EntryEdit,
  getAudio,
  getEntry,
  listEntries,
  resetInterruptedTranscriptions,
  updateEntry,
} from "../storage/journal.ts";
import {
  type ModelState,
  TranscriptionService,
} from "../transcription/transcription-service.ts";
import { importEntries } from "../storage/journal-import.ts";
import { getSetting, removeSetting, setSetting } from "../storage/settings.ts";
import {
  deleteAnalysis,
  listAnalyses,
  saveAnalysis,
} from "../storage/analyses.ts";
import { type DateRange, selectDreams } from "../insights/selection.ts";
import { appVersion } from "../version.ts";
import "./ai-settings.ts";
import "./dream-insights.ts";
import type { AiTask } from "./dream-detail.ts";
import "./dream-detail.ts";
import "./dream-list.ts";
import "./dream-recorder.ts";
import "./journal-export.ts";
import "./journal-import.ts";
import type { ImportSummary } from "./journal-import.ts";
import "./transcription-setup.ts";

/** An opened entry; `null` when it does not exist (anymore). */
type Detail = { entry: DreamEntry; audio: Blob | undefined } | null;

export class NachtschriftApp extends LitElement {
  static override properties = {
    route: { state: true },
    entries: { state: true },
    detail: { state: true },
    loadError: { state: true },
    dbState: { state: true },
    modelState: { state: true },
    progress: { state: true },
    openai: { state: true },
    analyses: { state: true },
    aiConsent: { state: true },
    aiChoice: { state: true },
    chromeAi: { state: true },
    chromeProgress: { state: true },
  };

  declare route: Route;
  declare entries: DreamEntry[] | undefined;
  /** `undefined` while the opened entry is loading. */
  declare detail: Detail | undefined;
  declare loadError: string;
  /** Upgrades across tabs: waiting for older tabs, or replaced by a newer one. */
  declare dbState: "ok" | "blocked" | "outdated";
  declare modelState: ModelState;
  /** Progress of running transcriptions by entry id. */
  declare progress: ReadonlyMap<string, number>;
  declare openai: OpenAiSettings | undefined;
  declare analyses: Analysis[];
  declare aiConsent: AiConsent | undefined;
  declare aiChoice: AiProviderChoice | undefined;
  declare chromeAi: LanguageModelAvailability | "unsupported";
  declare chromeProgress: number | undefined;

  #db: JournalDb | undefined;
  #transcription: TranscriptionService | undefined;

  constructor() {
    super();
    this.route = parseRoute(location.pathname);
    this.entries = undefined;
    this.detail = undefined;
    this.loadError = "";
    this.dbState = "ok";
    this.modelState = { name: "checking" };
    this.progress = new Map();
    this.openai = undefined;
    this.analyses = [];
    this.aiConsent = undefined;
    this.aiChoice = undefined;
    this.chromeAi = "unsupported";
    this.chromeProgress = undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener("popstate", this.#onPopState);
    this.addEventListener("click", this.#onLinkClick);
    void this.#load();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener("popstate", this.#onPopState);
    this.removeEventListener("click", this.#onLinkClick);
    this.#db?.close();
  }

  override render() {
    return html`
      <header>
        <h1>nachtschrift</h1>
        <nav>
          <a href="/">Träume</a> ·
          <a href=${INSIGHTS_PATH}>Gemeinsamkeiten</a> ·
          <a href=${SETTINGS_PATH}>Einstellungen</a>
        </nav>
      </header>
      <main>${this.#renderPage()}</main>
      <footer>
        <small>Version ${appVersion}</small>
      </footer>
    `;
  }

  #renderPage() {
    if (this.loadError) return html`<p role="alert">${this.loadError}</p>`;
    if (this.dbState === "outdated") {
      return html`
        <p role="alert">
          nachtschrift wurde in einem anderen Tab aktualisiert. Lade diese Seite
          neu, um weiterzumachen.
        </p>
        <button type="button" @click=${() => location.reload()}>
          Neu laden
        </button>
      `;
    }
    if (this.dbState === "blocked") {
      return html`<p role="status">
        nachtschrift wird aktualisiert. Bitte schließe die anderen Tabs oder
        Fenster mit nachtschrift; danach geht es hier automatisch weiter.
      </p>`;
    }

    switch (this.route.name) {
      case "list":
        return this.#renderList();
      case "entry":
        return this.#renderDetail();
      case "insights":
        return html`<dream-insights
          .entries=${this.entries ?? []}
          .analyses=${this.analyses}
          .aiConfigured=${this.#ai !== undefined}
          .aiConsent=${this.#hasConsent}
          .aiName=${aiName(this.#ai)}
          .aiLocal=${this.#ai?.name === "chrome"}
          .acceptAiConsent=${this.#acceptAiConsent}
          .analyze=${this.#analyze}
          .deleteAnalysis=${this.#deleteAnalysis}
        ></dream-insights>`;
      case "settings":
        return html`<ai-settings
          .openai=${this.openai}
          .consent=${this.aiConsent}
          .saveOpenAi=${this.#saveOpenAi}
          .removeOpenAi=${this.#removeOpenAi}
          .revokeConsent=${this.#revokeConsent}
          .choice=${this.aiChoice}
          .chromeAi=${this.chromeAi}
          .chromeProgress=${this.chromeProgress}
          .chooseProvider=${this.#chooseProvider}
          .downloadChromeAi=${this.#downloadChromeAi}
        ></ai-settings>`;
      case "not-found":
        return html`
          <h2>Seite nicht gefunden</h2>
          <p><a href="/">Zu deinen Träumen</a></p>
        `;
    }
  }

  #renderList() {
    return html`
      <p>Dein Traumjournal.</p>
      <dream-recorder .save=${this.#saveRecording}></dream-recorder>
      <transcription-setup
        .state=${this.modelState}
        .download=${this.#downloadModel}
      ></transcription-setup>
      <h2>Deine Träume</h2>
      ${
        this.entries
          ? html`<dream-list
              .entries=${this.entries}
              .progress=${this.progress}
            ></dream-list>`
          : html`<p>Träume werden geladen …</p>`
      }
      ${
        this.entries
          ? html`<journal-export
                .entries=${this.entries}
                .createExport=${this.#createExport}
              ></journal-export>
              <journal-import .importFile=${this.#importFile}></journal-import>`
          : ""
      }
    `;
  }

  #renderDetail() {
    const detail = this.detail;
    if (detail === undefined) return html`<p>Traum wird geladen …</p>`;
    if (detail === null) {
      return html`
        <h2>Traum nicht gefunden</h2>
        <p>Dieser Traum existiert nicht (mehr).</p>
        <p><a href="/">Zu deinen Träumen</a></p>
      `;
    }
    const id = detail.entry.id;
    return html`<dream-detail
      .entry=${detail.entry}
      .audio=${detail.audio}
      .saveEntry=${(edit: EntryEdit) => this.#updateEntry(id, edit)}
      .deleteEntry=${() => this.#deleteEntry(id)}
      .progress=${this.progress.get(id)}
      .canTranscribe=${this.modelState.name === "ready"}
      .retranscribe=${() => this.#transcribe(id)}
      .aiConfigured=${this.#ai !== undefined}
      .aiConsent=${this.#hasConsent}
      .aiName=${aiName(this.#ai)}
      .acceptAiConsent=${this.#acceptAiConsent}
      .runAi=${(task: AiTask) => this.#runAi(id, task)}
    ></dream-detail>`;
  }

  async #load() {
    try {
      this.#db = await openJournalDb(undefined, {
        onBlocked: () => {
          this.dbState = "blocked";
        },
        onVersionChange: () => {
          this.#db = undefined;
          this.dbState = "outdated";
        },
      });
      this.dbState = "ok";
      // Transcriptions that ran when the app was closed start over.
      await resetInterruptedTranscriptions(this.#db);
      this.entries = await listEntries(this.#db);
      this.openai = await getSetting(this.#db, "openai");
      this.aiConsent = await getSetting(this.#db, "aiConsent");
      this.aiChoice = await getSetting(this.#db, "aiProvider");
      this.analyses = await listAnalyses(this.#db);
    } catch (error) {
      console.error("Could not open the journal", error);
      this.loadError =
        "Das Traumjournal konnte nicht geöffnet werden. Im privaten Modus mancher Browser ist kein Speichern möglich.";
      return;
    }
    this.#startTranscription(this.#db);
    void this.#checkChromeAi();
    await this.#showRoute();
  }

  // ---- Routing ----

  #navigate(path: string, { replace = false } = {}) {
    if (replace) history.replaceState(null, "", path);
    else history.pushState(null, "", path);
    window.scrollTo(0, 0);
    void this.#showRoute();
  }

  #onPopState = () => {
    void this.#showRoute();
  };

  // Links stay real links (open in new tab, copy address, …); plain clicks on
  // same-origin links are handled here instead of loading the page again.
  #onLinkClick = (event: MouseEvent) => {
    const link = event
      .composedPath()
      .find(
        (node): node is HTMLAnchorElement => node instanceof HTMLAnchorElement,
      );
    if (!link) return;
    const routable = isRoutableClick(
      event,
      {
        origin: link.origin,
        target: link.target,
        hasDownload: link.hasAttribute("download"),
      },
      location.origin,
    );
    if (!routable) return;
    event.preventDefault();
    this.#navigate(link.pathname);
  };

  async #showRoute() {
    const route = parseRoute(location.pathname);
    this.route = route;
    if (route.name !== "entry") {
      this.#setTitle();
      return;
    }

    this.detail = undefined;
    const db = this.#db;
    if (!db) return;
    const [entry, audio] = await Promise.all([
      getEntry(db, route.id),
      getAudio(db, route.id),
    ]);
    // The user may have navigated on while loading.
    if (this.route !== route) return;
    this.detail = entry ? { entry, audio } : null;
    this.#setTitle(entry);
  }

  #setTitle(entry?: DreamEntry) {
    document.title = entry
      ? `${entryHeadline(entry) || formatEntryDate(entry)} – nachtschrift`
      : "nachtschrift";
  }

  // ---- Data ----

  // Arrow function: passed to <dream-recorder> as a property.
  #saveRecording = async (recording: RecordingResult): Promise<void> => {
    if (!this.#db) throw new Error("Journal is not open");
    const entry = await createEntryFromRecording(this.#db, recording);
    this.entries = [entry, ...(this.entries ?? [])];
    void this.#transcribe(entry.id);
  };

  async #updateEntry(id: string, edit: EntryEdit): Promise<void> {
    if (!this.#db) throw new Error("Journal is not open");
    this.#showEntryChange(await updateEntry(this.#db, id, edit));
  }

  /** Puts a stored change of an entry into the list and the open detail. */
  #showEntryChange(updated: DreamEntry) {
    this.entries = this.entries?.map((entry) =>
      entry.id === updated.id ? updated : entry,
    );
    if (this.detail?.entry.id !== updated.id) return;
    this.detail = { ...this.detail, entry: updated };
    this.#setTitle(updated);
  }

  // ---- AI ----

  // Arrow functions: passed to child components as properties.
  #saveOpenAi = async (settings: OpenAiSettings): Promise<void> => {
    const db = this.#requireDb();
    await setSetting(db, "openai", settings);
    this.openai = settings;
  };

  #removeOpenAi = async (): Promise<void> => {
    await removeSetting(this.#requireDb(), "openai");
    this.openai = undefined;
  };

  #acceptAiConsent = async (): Promise<void> => {
    const consent = { acceptedAt: new Date().toISOString() };
    await setSetting(this.#requireDb(), "aiConsent", consent);
    this.aiConsent = consent;
  };

  #revokeConsent = async (): Promise<void> => {
    await removeSetting(this.#requireDb(), "aiConsent");
    this.aiConsent = undefined;
  };

  get #ai(): ActiveAi | undefined {
    return activeAi(this.aiChoice, this.openai, this.chromeAi);
  }

  /** Consent is only needed when dreams leave the device. */
  get #hasConsent(): boolean {
    return !needsConsent(this.#ai) || this.aiConsent !== undefined;
  }

  #provider(): AiProvider {
    const ai = this.#ai;
    // Never send anything without a provider and, for OpenAI, consent.
    if (!ai || !this.#hasConsent) throw new Error("AI is not set up");
    return ai.name === "chrome"
      ? new ChromeAiProvider()
      : new OpenAiProvider(ai.settings);
  }

  async #checkChromeAi() {
    this.chromeAi = await chromeAiAvailability();
  }

  #chooseProvider = async (choice: AiProviderChoice): Promise<void> => {
    await setSetting(this.#requireDb(), "aiProvider", choice);
    this.aiChoice = choice;
  };

  // Called straight from the click: Chrome only downloads with user activation.
  #downloadChromeAi = async (): Promise<void> => {
    this.chromeAi = "downloading";
    this.chromeProgress = 0;
    try {
      await downloadChromeAi((fraction) => {
        this.chromeProgress = fraction;
      });
    } finally {
      this.chromeProgress = undefined;
      await this.#checkChromeAi();
    }
  };

  async #runAi(id: string, task: AiTask): Promise<void> {
    const db = this.#requireDb();
    const provider = this.#provider();
    const entry = await getEntry(db, id);
    if (!entry) throw new Error(`Entry ${id} not found`);

    const edit =
      task === "label"
        ? { labels: await provider.label(entry) }
        : { summary: await provider.summarize(entry) };
    this.#showEntryChange(await updateEntry(db, id, edit));
  }

  #analyze = async (range: DateRange): Promise<void> => {
    const db = this.#requireDb();
    const provider = this.#provider();
    const dreams = selectDreams(await listEntries(db), range);
    const commonalities = await provider.findCommonalities(dreams);
    await saveAnalysis(db, {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      ...range,
      entryIds: dreams.map((dream) => dream.id),
      commonalities,
    });
    this.analyses = await listAnalyses(db);
  };

  #deleteAnalysis = async (id: string): Promise<void> => {
    const db = this.#requireDb();
    await deleteAnalysis(db, id);
    this.analyses = await listAnalyses(db);
  };

  #requireDb(): JournalDb {
    if (!this.#db) throw new Error("Journal is not open");
    return this.#db;
  }

  // ---- Export ----

  // Arrow function: passed to a child component as a property.
  #createExport = async (includeAudio: boolean): Promise<File> => {
    if (!this.#db) throw new Error("Journal is not open");
    const db = this.#db;
    // Oldest first: the export reads like a diary.
    const entries = (await listEntries(db)).reverse();
    const audio = new Map<string, Uint8Array>();
    if (includeAudio) {
      for (const entry of entries) {
        const blob = entry.audio ? await getAudio(db, entry.id) : undefined;
        if (blob) audio.set(entry.id, new Uint8Array(await blob.arrayBuffer()));
      }
    }
    const now = new Date();
    const zip = buildExport({ entries, audio, now });
    return new File([zip], exportFileName(now), { type: "application/zip" });
  };

  // Arrow function: passed to a child component as a property.
  #importFile = async (file: File): Promise<ImportSummary> => {
    if (!this.#db) throw new Error("Journal is not open");
    const db = this.#db;
    // Validates the whole file before anything is written.
    const parsed = parseImport(new Uint8Array(await file.arrayBuffer()));
    const result = await importEntries(db, parsed.entries);
    this.entries = await listEntries(db);
    for (const entry of [...result.added, ...result.updated]) {
      if (entry.transcriptionStatus === "pending") {
        await this.#transcription?.transcribe(entry.id);
      }
    }
    return {
      added: result.added.length,
      updated: result.updated.length,
      skipped: result.skipped,
      invalid: parsed.invalid,
    };
  };

  // ---- Transcription ----

  #startTranscription(db: JournalDb) {
    this.#transcription = new TranscriptionService(db, {
      onModelState: (state) => {
        this.modelState = state;
      },
      onEntryChange: (entry) => this.#showEntryChange(entry),
      onProgress: (id, fraction) => {
        const progress = new Map(this.progress);
        if (fraction === undefined) progress.delete(id);
        else progress.set(id, fraction);
        this.progress = progress;
      },
    });
    void this.#transcription.start();
  }

  // Arrow function: passed to <transcription-setup> as a property.
  #downloadModel = () => {
    void this.#transcription?.download();
  };

  async #transcribe(id: string): Promise<void> {
    await this.#transcription?.transcribe(id);
  }

  async #deleteEntry(id: string): Promise<void> {
    if (!this.#db) throw new Error("Journal is not open");
    await deleteEntry(this.#db, id);
    this.entries = this.entries?.filter((entry) => entry.id !== id);
    // Replace the history entry, so "back" does not lead to the deleted dream.
    this.#navigate("/", { replace: true });
  }
}

customElements.define("nachtschrift-app", NachtschriftApp);

declare global {
  interface HTMLElementTagNameMap {
    "nachtschrift-app": NachtschriftApp;
  }
}
