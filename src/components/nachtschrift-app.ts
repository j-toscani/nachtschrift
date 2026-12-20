import { html, LitElement } from "lit";
import { appVersion } from "../version.ts";

export class NachtschriftApp extends LitElement {
  override render() {
    return html`
      <main>
        <h1>nachtschrift</h1>
        <p>Dein Traumjournal.</p>
      </main>
      <footer>
        <small>Version ${appVersion}</small>
      </footer>
    `;
  }
}

customElements.define("nachtschrift-app", NachtschriftApp);

declare global {
  interface HTMLElementTagNameMap {
    "nachtschrift-app": NachtschriftApp;
  }
}
