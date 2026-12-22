import { html, LitElement, nothing } from "lit";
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
    // One button that toggles between start and stop: it keeps the keyboard
    // focus across all states. While the microphone starts or the recording
    // is saved it is only aria-disabled, because a disabled button would lose
    // the focus.
    const busy = this.state === "starting" || this.state === "saving";
    return html`
      <button
        type="button"
        aria-disabled=${String(busy)}
        @click=${this.#onClick}
      >
        ${this.state === "recording" ? "Aufnahme beenden" : "Traum aufnehmen"}
      </button>
      <p role="status">${this.#statusText()}</p>
      ${this.error ? html`<p role="alert">${this.error}</p>` : nothing}
    `;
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

  #onClick() {
    if (this.state === "idle") {
      void this.#start();
      return;
    }
    if (this.state === "recording") void this.#stop();
  }

  async #start() {
    this.error = "";
    this.state = "starting";
    const recorder = new AudioRecorder();
    try {
      await recorder.start();
    } catch (error) {
      console.error("Could not start recording", error);
      this.#fail(RECORDING_ERROR_MESSAGES[classifyRecordingError(error)]);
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
    this.#recorder = undefined;
    this.#stopTimer();
    this.state = "saving";

    let recording: RecordingResult;
    try {
      recording = await recorder.stop();
    } catch (error) {
      console.error("Recording failed", error);
      this.#fail(RECORDING_ERROR_MESSAGES.failed);
      return;
    }

    try {
      await this.save(recording);
    } catch (error) {
      console.error("Could not save recording", error);
      this.#fail(
        "Die Aufnahme konnte nicht gespeichert werden. Ist der Speicher des Geräts voll?",
      );
      return;
    }

    this.state = "idle";
  }

  #fail(message: string) {
    this.error = message;
    this.state = "idle";
  }

  #stopTimer() {
    clearInterval(this.#timer);
    this.#timer = undefined;
  }
}

customElements.define("dream-recorder", DreamRecorder);

declare global {
  interface HTMLElementTagNameMap {
    "dream-recorder": DreamRecorder;
  }
}
