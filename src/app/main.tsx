import "@fontsource-variable/plus-jakarta-sans/wght.css";
import "@fontsource/amiri-quran/arabic-400.css";
import "./styles.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { applyTheme, watchSystemTheme } from "./lib/theme";
import { router } from "./router";

applyTheme();
watchSystemTheme();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
