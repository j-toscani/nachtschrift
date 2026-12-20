import { html, LitElement } from "lit";

export class NachtschriftApp extends LitElement {
  override render() {
    return html`
      <main>
        <h1>nachtschrift</h1>
        <p>Dein Traumjournal.</p>
      </main>
    `;
  }
}

customElements.define("nachtschrift-app", NachtschriftApp);

declare global {
  interface HTMLElementTagNameMap {
    "nachtschrift-app": NachtschriftApp;
  }
}
