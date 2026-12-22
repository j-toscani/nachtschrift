import "./components/nachtschrift-app.ts";
import { setUpPwa } from "./pwa/register.ts";

setUpPwa().catch((error: unknown) => {
  console.error("PWA setup failed", error);
});
