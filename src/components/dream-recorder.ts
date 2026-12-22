import { html, LitElement, nothing, type PropertyValues } from "lit";
import { AudioRecorder, type RecordingResult } from "../recording/recorder.ts";
import {
  classifyRecordingError,
  formatDuration,
  RECORDING_ERROR_MESSAGES,
} from "../recording/recording.ts";

type State = "idle" | "starting" | "recording" | "saving";

/**
 * Start/stop recording. Hands the finished recording to `save`; shows
 * microphone and saving errors.
 */
export class DreamRecorder extends LitElement {
  static override properties = {
    save: { attribute: false },
    state: { state: true },
    elapsedMs: { state: true },
    error: { state: true },
  };

  declare save: (recording: RecordingResult) => Promise<void>;
  declare state: State;
  declare elapsedMs: number;
  declare error: string;

  #recorder: AudioRecorder | undefined;
  #timer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    super();
    this.save = () => Promise.resolve();
    this.state = "idle";
    this.elapsedMs = 0;
    this.error = "";
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#stopTimer();
    this.#recorder?.cancel();
  }

  override render() {
    return html`
      ${
        this.state === "recording"
          ? html`<button id="stop" type="button" @click=${this.#stop}>
              Aufnahme beenden
            </button>`
          : html`<button
              id="start"
              type="button"
              ?disabled=${this.state !== "idle"}
              @click=${this.#start}
            >
              Traum aufnehmen
            </button>`
      }
      <p role="status">${this.#statusText()}</p>
      ${this.error ? html`<p role="alert">${this.error}</p>` : nothing}
    `;
  }

  protected override updated(changed: PropertyValues<this>): void {
    // The clicked button is replaced by the other one: move the focus along
    // so keyboard users can stop right away and start the next recording.
    if (changed.has("state")) {
      if (this.state === "recording") this.#focus("#stop");
      if (changed.get("state") === "saving") this.#focus("#start");
    }
  }

  #statusText() {
    switch (this.state) {
      case "starting":
        return "Mikrofon wird gestartet …";
      case "recording":
        return `Aufnahme läuft: ${formatDuration(this.elapsedMs)}`;
      case "saving":
        return "Aufnahme wird gespeichert …";
      default:
        return nothing;
    }
  }

  async #start() {
    this.error = "";
    this.state = "starting";
    const recorder = new AudioRecorder();
    try {
      await recorder.start();
    } catch (error) {
      console.error("Could not start recording", error);
      this.error = RECORDING_ERROR_MESSAGES[classifyRecordingError(error)];
      this.state = "idle";
      return;
    }
    this.#recorder = recorder;
    this.elapsedMs = 0;
    this.state = "recording";
    this.#timer = setInterval(() => {
      this.elapsedMs = recorder.elapsedMs;
    }, 250);
  }

  async #stop() {
    const recorder = this.#recorder;
    if (!recorder) return;
    this.#stopTimer();
    this.state = "saving";
    try {
      const recording = await recorder.stop().catch((error: unknown) => {
        console.error("Recording failed", error);
        throw new Error(RECORDING_ERROR_MESSAGES.failed);
      });
      await this.save(recording).catch((error: unknown) => {
        console.error("Could not save recording", error);
        throw new Error(
          "Die Aufnahme konnte nicht gespeichert werden. Ist der Speicher des Geräts voll?",
        );
      });
    } catch (error) {
      this.error = (error as Error).message;
    } finally {
      this.#recorder = undefined;
      this.state = "idle";
    }
  }

  #stopTimer() {
    clearInterval(this.#timer);
    this.#timer = undefined;
  }

  #focus(selector: string) {
    this.renderRoot.querySelector<HTMLElement>(selector)?.focus();
  }
}

customElements.define("dream-recorder", DreamRecorder);

declare global {
  interface HTMLElementTagNameMap {
    "dream-recorder": DreamRecorder;
  }
}
