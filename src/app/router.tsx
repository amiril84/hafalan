import { createBrowserRouter } from "react-router";
import { ComingSoon } from "./pages/ComingSoon";
import { NotFound } from "./pages/NotFound";

export const router = createBrowserRouter([
  { path: "/", element: <ComingSoon /> },
  { path: "*", element: <NotFound /> },
]);
