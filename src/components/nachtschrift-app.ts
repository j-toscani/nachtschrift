import { html, LitElement } from "lit";
import { entryHeadline, formatEntryDate } from "../journal/entry-text.ts";
import type { RecordingResult } from "../recording/recorder.ts";
import { isRoutableClick, parseRoute, type Route } from "../routing/routes.ts";
import {
  type DreamEntry,
  type JournalDb,
  openJournalDb,
} from "../storage/db.ts";
import {
  createEntryFromRecording,
  deleteEntry,
  type EntryEdit,
  getAudio,
  getEntry,
  listEntries,
  updateEntry,
} from "../storage/journal.ts";
import { appVersion } from "../version.ts";
import "./dream-detail.ts";
import "./dream-list.ts";
import "./dream-recorder.ts";

/** An opened entry; `null` when it does not exist (anymore). */
type Detail = { entry: DreamEntry; audio: Blob | undefined } | null;

export class NachtschriftApp extends LitElement {
  static override properties = {
    route: { state: true },
    entries: { state: true },
    detail: { state: true },
    loadError: { state: true },
  };

  declare route: Route;
  declare entries: DreamEntry[] | undefined;
  /** `undefined` while the opened entry is loading. */
  declare detail: Detail | undefined;
  declare loadError: string;

  #db: JournalDb | undefined;

  constructor() {
    super();
    this.route = parseRoute(location.pathname);
    this.entries = undefined;
    this.detail = undefined;
    this.loadError = "";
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
      <header><h1>nachtschrift</h1></header>
      <main>${this.#renderPage()}</main>
      <footer>
        <small>Version ${appVersion}</small>
      </footer>
    `;
  }

  #renderPage() {
    if (this.loadError) return html`<p role="alert">${this.loadError}</p>`;

    switch (this.route.name) {
      case "list":
        return this.#renderList();
      case "entry":
        return this.#renderDetail();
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
      <h2>Deine Träume</h2>
      ${
        this.entries
          ? html`<dream-list .entries=${this.entries}></dream-list>`
          : html`<p>Träume werden geladen …</p>`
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
    ></dream-detail>`;
  }

  async #load() {
    try {
      this.#db = await openJournalDb();
      this.entries = await listEntries(this.#db);
    } catch (error) {
      console.error("Could not open the journal", error);
      this.loadError =
        "Das Traumjournal konnte nicht geöffnet werden. Im privaten Modus mancher Browser ist kein Speichern möglich.";
      return;
    }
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
  };

  async #updateEntry(id: string, edit: EntryEdit): Promise<void> {
    if (!this.#db) throw new Error("Journal is not open");
    const updated = await updateEntry(this.#db, id, edit);
    this.entries = this.entries?.map((entry) =>
      entry.id === id ? updated : entry,
    );
    if (this.detail?.entry.id === id) {
      this.detail = { ...this.detail, entry: updated };
      this.#setTitle(updated);
    }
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
