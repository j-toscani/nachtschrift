import { requestPersistentStorage } from "./persistent-storage.ts";

// Set by scripts/build.ts. Undefined in the dev server, where no service
// worker is built, so the app always loads fresh code there.
declare const __SERVICE_WORKER__: boolean | undefined;

export async function setUpPwa(): Promise<void> {
  if (
    typeof __SERVICE_WORKER__ !== "undefined" &&
    "serviceWorker" in navigator
  ) {
    const registration = await navigator.serviceWorker.register("/sw.js");
    // Look for a new deployment whenever the app comes back to the foreground,
    // so it is ready to activate on the next start.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") void registration.update();
    });
  }

  const persistent = await requestPersistentStorage(navigator.storage);
  if (!persistent) {
    console.warn(
      "Persistent storage not granted; the browser may evict data when space is low.",
    );
  }
}
