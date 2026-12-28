import { createRoot } from "react-dom/client";
import App from "../app/page";
import "../app/globals.css";
import "../app/creation.css";
import "../app/word-cloud.css";

createRoot(document.getElementById("root")!).render(<App />);
