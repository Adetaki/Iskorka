import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";

// DEV-only: доступ к сторам из CDP-скриптов для визуальной проверки (в прод не попадает).
if (import.meta.env.DEV) {
  void Promise.all([import("./store/usePlayerStore"), import("./store/useThemeStore")]).then(
    ([player, theme]) => {
      const w = window as unknown as {
        __playerStore?: typeof player.usePlayerStore;
        __themeStore?: typeof theme.useThemeStore;
      };
      w.__playerStore = player.usePlayerStore;
      w.__themeStore = theme.useThemeStore;
    },
  );
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
