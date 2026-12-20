import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "skullet/styles.css";
import "./index.css";
import App from "./App.jsx";
import { reloadOnceForNewBuild } from "./utils/lazyWithRetry";

window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  reloadOnceForNewBuild();
});

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
