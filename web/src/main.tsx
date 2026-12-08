import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Inter Tight (Style A · Afterglow) loads from Google Fonts in index.html.
import "./index.css";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
