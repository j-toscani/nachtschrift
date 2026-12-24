import { html, LitElement } from "lit";

/**
 * Asks once before dreams are sent to the AI provider (ADR 0003). The caller
 * stores the consent; this only asks.
 */
export class AiConsentDialog extends LitElement {
  #answer: ((accepted: boolean) => void) | undefined;

  /** Opens the dialog; resolves with whether the user agreed. */
  ask(): Promise<boolean> {
    this.#answer?.(false);
    const dialog = this.renderRoot.querySelector("dialog");
    if (!dialog) return Promise.resolve(false);
    dialog.returnValue = "";
    dialog.showModal();
    return new Promise((resolve) => {
      this.#answer = resolve;
    });
  }

  override render() {
    return html`
      <dialog aria-labelledby="ai-consent-heading" @close=${this.#onClose}>
        <form method="dialog">
          <h3 id="ai-consent-heading">Daten an OpenAI senden?</h3>
          <p>
            Für KI-Funktionen werden Titel und Transkript der betroffenen Träume
            an OpenAI (USA) gesendet. Die Aufnahmen selbst bleiben auf dem
            Gerät. OpenAI verwendet Daten aus der API nach eigenen Angaben nicht
            zum Training.
          </p>
          <p>Du kannst die Zustimmung in den Einstellungen widerrufen.</p>
          <button value="cancel" autofocus>Abbrechen</button>
          <button value="accept">Zustimmen und senden</button>
        </form>
      </dialog>
    `;
  }

  #onClose(event: Event) {
    const accepted =
      (event.currentTarget as HTMLDialogElement).returnValue === "accept";
    this.#answer?.(accepted);
    this.#answer = undefined;
  }
}

customElements.define("ai-consent-dialog", AiConsentDialog);

declare global {
  interface HTMLElementTagNameMap {
    "ai-consent-dialog": AiConsentDialog;
  }
}
