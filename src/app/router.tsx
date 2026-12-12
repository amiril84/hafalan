import { createBrowserRouter, Navigate } from "react-router";
import { AdminOnly, AppShell } from "./components/AppShell";
import { AdminLayout, AdminPlaceholder } from "./pages/admin/AdminLayout";
import { AdminInvites } from "./pages/admin/Invites";
import { AdminMasterTab } from "./pages/admin/MasterTab";
import { Home } from "./pages/Home";
import { Landing } from "./pages/Landing";
import { Login } from "./pages/Login";
import { DetailPage } from "./pages/Detail";
import { MasterPage } from "./pages/Master";
import { NotFound } from "./pages/NotFound";
import { Placeholder } from "./pages/Placeholder";
import { Register } from "./pages/Register";
import { TafsirPage } from "./pages/Tafsir";

export const router = createBrowserRouter([
  { path: "/", element: <Landing /> },
  { path: "/masuk", element: <Login /> },
  { path: "/daftar", element: <Register /> },
  { path: "/undangan/:code", element: <Register /> },
  {
    element: <AppShell />,
    children: [
      { path: "/beranda", element: <Home /> },
      { path: "/master", element: <MasterPage /> },
      { path: "/ajukan", element: <Placeholder title="Ajukan hafalan" stage={7} /> },
      { path: "/hafalan/:surah/:range", element: <DetailPage /> },
      { path: "/hafalan/:surah/:range/tafsir/:ayat", element: <TafsirPage /> },
      {
        path: "/admin",
        element: <AdminOnly />,
        children: [
          {
            element: <AdminLayout />,
            children: [
              { index: true, element: <Navigate to="/admin/master" replace /> },
              { path: "master", element: <AdminMasterTab /> },
              { path: "permintaan", element: <AdminPlaceholder title="Permintaan" stage={7} /> },
              { path: "undangan", element: <AdminInvites /> },
              { path: "pengguna", element: <AdminPlaceholder title="Pengguna" stage={7} /> },
            ],
          },
        ],
      },
    ],
  },
  { path: "*", element: <NotFound /> },
]);
