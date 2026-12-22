import { html, LitElement, nothing } from "lit";
import { WHISPER_MODEL } from "../transcription/model.ts";
import { formatMegabytes } from "../transcription/status-text.ts";
import type { ModelState } from "../transcription/transcription-service.ts";

/**
 * State of the on-device transcription model: asks for the one-time download,
 * shows its progress and errors. Shows nothing once the model is ready.
 */
export class TranscriptionSetup extends LitElement {
  static override properties = {
    state: { attribute: false },
    download: { attribute: false },
  };

  declare state: ModelState;
  declare download: () => void;

  constructor() {
    super();
    this.state = { name: "checking" };
    this.download = () => undefined;
  }

  override render() {
    const state = this.state;
    switch (state.name) {
      case "checking":
      case "ready":
        return nothing;
      case "unsupported":
        return html`<p>
          Die automatische Transkription ist in diesem Browser nicht verfügbar.
          Du kannst deine Träume selbst aufschreiben.
        </p>`;
      case "missing":
        return this.#renderMissing(state.storage);
      case "loading":
        return this.#renderLoading(state);
      case "error":
        return html`
          <p role="alert">
            ${
              state.firstDownload
                ? "Das Sprachmodell konnte nicht heruntergeladen werden. Prüfe die Internetverbindung."
                : "Das Sprachmodell konnte nicht geladen werden."
            }
          </p>
          <button type="button" @click=${this.download}>
            Erneut versuchen
          </button>
        `;
    }
  }

  #renderMissing(storage: StorageEstimate | undefined) {
    const size = WHISPER_MODEL.sizeBytes;
    const free =
      storage?.quota !== undefined
        ? storage.quota - (storage.usage ?? 0)
        : undefined;
    return html`
      <section aria-labelledby="setup-heading">
        <h2 id="setup-heading">Automatische Transkription</h2>
        <p>
          Damit aus deinen Aufnahmen Text wird, lädt die App einmalig ein
          Sprachmodell herunter (${formatMegabytes(size)}, am besten im WLAN).
          Danach funktioniert die Transkription ohne Internet, und deine
          Aufnahmen verlassen das Gerät nicht.
        </p>
        ${
          free === undefined
            ? nothing
            : html`<p>
                Freier Speicher für die App: ${formatMegabytes(free)}.
              </p>`
        }
        ${
          free !== undefined && free < size * 1.2
            ? html`<p role="alert">
                Der freie Speicher reicht möglicherweise nicht aus.
              </p>`
            : nothing
        }
        <button type="button" @click=${this.download}>
          Sprachmodell herunterladen
        </button>
      </section>
    `;
  }

  #renderLoading(state: Extract<ModelState, { name: "loading" }>) {
    const label = state.firstDownload
      ? "Sprachmodell wird heruntergeladen …"
      : "Sprachmodell wird geladen …";
    // Without a value the bar is indeterminate (size not known yet).
    const known = state.total > 0;
    return html`
      <p>
        <label for="model-progress">${label}</label><br />
        <progress
          id="model-progress"
          max=${known ? state.total : nothing}
          value=${known ? state.loaded : nothing}
        ></progress>
        ${
          known && state.firstDownload
            ? html`<small>
                ${formatMegabytes(state.loaded)} von
                ${formatMegabytes(state.total)}
              </small>`
            : nothing
        }
      </p>
    `;
  }
}

customElements.define("transcription-setup", TranscriptionSetup);

declare global {
  interface HTMLElementTagNameMap {
    "transcription-setup": TranscriptionSetup;
  }
}
