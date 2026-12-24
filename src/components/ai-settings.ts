import { html, LitElement, nothing } from "lit";
import { DEFAULT_OPENAI_MODEL } from "../ai/openai.ts";
import type { AiConsent, OpenAiSettings } from "../storage/db.ts";

/**
 * Settings of the AI features: the user's own OpenAI API key, the model and
 * the consent to send dreams to OpenAI. Persisting is done by the app.
 */
export class AiSettings extends LitElement {
  static override properties = {
    openai: { attribute: false },
    consent: { attribute: false },
    saveOpenAi: { attribute: false },
    removeOpenAi: { attribute: false },
    revokeConsent: { attribute: false },
    status: { state: true },
    error: { state: true },
  };

  declare openai: OpenAiSettings | undefined;
  declare consent: AiConsent | undefined;
  declare saveOpenAi: (settings: OpenAiSettings) => Promise<void>;
  declare removeOpenAi: () => Promise<void>;
  declare revokeConsent: () => Promise<void>;
  declare status: string;
  declare error: string;

  constructor() {
    super();
    this.openai = undefined;
    this.consent = undefined;
    this.saveOpenAi = () => Promise.resolve();
    this.removeOpenAi = () => Promise.resolve();
    this.revokeConsent = () => Promise.resolve();
    this.status = "";
    this.error = "";
  }

  protected override firstUpdated(): void {
    this.renderRoot.querySelector<HTMLElement>("h2")?.focus();
  }

  override render() {
    return html`
      <h2 tabindex="-1">Einstellungen</h2>
      <h3>KI-Funktionen mit OpenAI</h3>
      <p>
        Labels und Zusammenfassungen erstellt OpenAI. Dafür brauchst du einen
        eigenen API-Schlüssel von
        <a href="https://platform.openai.com/api-keys" target="_blank"
          >platform.openai.com</a
        >
        mit eingerichteter Abrechnung. Ein ChatGPT-Abo enthält keinen
        API-Zugang. Die Kosten liegen bei etwa einem Zehntel Cent pro Traum.
      </p>
      <form @submit=${this.#onSubmit}>
        <p>
          <label for="api-key">API-Schlüssel</label><br />
          <input
            id="api-key"
            name="apiKey"
            type="password"
            autocomplete="off"
            spellcheck="false"
            required
            .value=${this.openai?.apiKey ?? ""}
          />
        </p>
        <p>
          <label for="model">Modell</label><br />
          <input
            id="model"
            name="model"
            spellcheck="false"
            aria-describedby="model-hint"
            placeholder=${DEFAULT_OPENAI_MODEL}
            .value=${this.openai?.model ?? ""}
          /><br />
          <small id="model-hint"
            >Leer lassen für ${DEFAULT_OPENAI_MODEL}.</small
          >
        </p>
        <p>
          Der Schlüssel wird nur auf diesem Gerät gespeichert und nie
          exportiert.
        </p>
        <button type="submit">Speichern</button>
        ${
          this.openai
            ? html`<button type="button" @click=${this.#onRemove}>
                Schlüssel entfernen
              </button>`
            : nothing
        }
        <span role="status">${this.status}</span>
      </form>
      ${this.error ? html`<p role="alert">${this.error}</p>` : nothing}

      <h3>Zustimmung</h3>
      ${
        this.consent
          ? html`<p>
                Du hast am
                ${new Date(this.consent.acceptedAt).toLocaleDateString("de-DE")}
                zugestimmt, dass Titel und Transkript eines Traums an OpenAI
                gesendet werden, wenn du eine KI-Funktion nutzt.
              </p>
              <button type="button" @click=${this.#onRevoke}>
                Zustimmung widerrufen
              </button>`
          : html`<p>
              Vor der ersten Anfrage fragt die App, ob Daten an OpenAI gesendet
              werden dürfen.
            </p>`
      }
    `;
  }

  async #onSubmit(event: SubmitEvent) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const field = (name: string) =>
      (form.elements.namedItem(name) as HTMLInputElement).value.trim();
    await this.#run("Gespeichert.", () =>
      this.saveOpenAi({ apiKey: field("apiKey"), model: field("model") }),
    );
  }

  async #onRemove() {
    await this.#run("Schlüssel entfernt.", () => this.removeOpenAi());
  }

  async #onRevoke() {
    await this.#run("Zustimmung widerrufen.", () => this.revokeConsent());
  }

  async #run(done: string, action: () => Promise<void>) {
    this.error = "";
    this.status = "";
    try {
      await action();
    } catch (error) {
      console.error("Could not save settings", error);
      this.error = "Die Einstellungen konnten nicht gespeichert werden.";
      return;
    }
    this.status = done;
  }
}

customElements.define("ai-settings", AiSettings);

declare global {
  interface HTMLElementTagNameMap {
    "ai-settings": AiSettings;
  }
}
