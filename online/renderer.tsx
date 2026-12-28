import { createRoot } from "react-dom/client";
import App from "../app/page";
import { offlineWorker } from "../lib/edition";
import "../app/globals.css";
import "../app/creation.css";
import "../app/word-cloud.css";
import "./online.css";

createRoot(document.getElementById("root")!).render(<App />);

// No account, tracking, content upload or API proxy. The optional cache holds
// only the application files listed at build time, never author data.
if (window.isSecureContext) {
  offlineWorker()
    ?.register("./sw.js", { scope: "./", updateViaCache: "none" })
    .catch(() => {
      // IndexedDB and writing do not depend on offline asset caching.
    });
}
