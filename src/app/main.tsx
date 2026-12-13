import "@fontsource-variable/plus-jakarta-sans/wght.css";
import "@fontsource/amiri-quran/arabic-400.css";
import "./styles.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { ToastProvider } from "./components/Toast";
import { AuthProvider } from "./lib/auth";
import { registerServiceWorker } from "./lib/pwa";
import { applyTheme, watchSystemTheme } from "./lib/theme";
import { router } from "./router";

applyTheme();
watchSystemTheme();
registerServiceWorker();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </AuthProvider>
  </StrictMode>,
);
