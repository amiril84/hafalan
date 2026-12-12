import { createBrowserRouter, Navigate } from "react-router";
import { AdminOnly, AppShell } from "./components/AppShell";
import { AdminLayout } from "./pages/admin/AdminLayout";
import { AdminRequestsTab } from "./pages/admin/RequestsTab";
import { AdminUserDetailPage, AdminUsersTab } from "./pages/admin/UsersTab";
import { AdminInvites } from "./pages/admin/Invites";
import { AdminMasterTab } from "./pages/admin/MasterTab";
import { Home } from "./pages/Home";
import { Landing } from "./pages/Landing";
import { Login } from "./pages/Login";
import { DetailPage } from "./pages/Detail";
import { MasterPage } from "./pages/Master";
import { NotFound } from "./pages/NotFound";
import { Register } from "./pages/Register";
import { AjukanPage } from "./pages/Ajukan";
import { RequestsPage } from "./pages/Requests";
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
      { path: "/ajukan", element: <AjukanPage /> },
      { path: "/permintaan", element: <RequestsPage /> },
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
              { path: "permintaan", element: <AdminRequestsTab /> },
              { path: "undangan", element: <AdminInvites /> },
              { path: "pengguna", element: <AdminUsersTab /> },
              { path: "pengguna/:id", element: <AdminUserDetailPage /> },
            ],
          },
        ],
      },
    ],
  },
  { path: "*", element: <NotFound /> },
]);
