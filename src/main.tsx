import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { PublicScreen } from "./PublicScreen";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Elemento root mancante");

const isPublicScreen = new URLSearchParams(window.location.search).has("schermo");

createRoot(root).render(
  <StrictMode>
    {isPublicScreen ? <PublicScreen /> : <App />}
  </StrictMode>,
);
