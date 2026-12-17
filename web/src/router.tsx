import { MapRoute } from "./pages/map/map-route";
import { FailureCodeAdminPage } from "./pages/failure-code-admin-page";
import { AccountNotificationsPage } from "./pages/account-notifications-page";
import { ReportsPage } from "./pages/reports-page";
import { NavigationProvider } from "./navigation/navigation-provider";
import { DetailListLayout } from "./components/detail-list-layout";
import { WorkOrdersPage } from "./pages/work-orders-page";
import { WorkOrderDetailPage } from "./pages/work-order-detail-page";
import { LoginPage } from "./pages/login-page";
import { RequireSession } from "./components/require-session";
import { createBrowserRouter, Navigate } from "react-router-dom";
import { AppLayout } from "./components/app-layout";
import { TeamsPage } from "./pages/teams-page";
import { TeamDetailPage } from "./pages/team-detail-page";
import { WorkforceUsersPage } from "./pages/workforce-users-page";
import { WorkforceUserDetailPage } from "./pages/workforce-user-detail-page";
import { NotFoundPage } from "./pages/not-found-page";

import { HomePage as DashboardPage } from "./pages/home/home-page";
import { LeavesPage, LeaveDetailPage } from "./leaves/leaves-page";
import { ProfilePage } from "./pages/profile-page";
import { ShiftsPage } from "./pages/shifts-page";

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  {
    element: <RequireSession />,
    children: [
      {
        path: "/",
        element: (
          <NavigationProvider>
            <AppLayout />
          </NavigationProvider>
        ),
        children: [
          {
            index: true,
            element: <Navigate to="/dashboard" replace />,
          },
          { path: "dashboard", element: <DashboardPage /> },
          {
            path: "inventory/warehouses",
            lazy: async () => {
              const { InventoryList } =
                await import("./inventory/inventory-list");
              return { element: <InventoryList kind="warehouses" /> };
            },
          },
          {
            path: "inventory/warehouses/:id",
            lazy: async () => {
              const { WarehouseDetail } =
                await import("./inventory/warehouse-detail");
              return { element: <WarehouseDetail /> };
            },
          },
          {
            path: "inventory/materials",
            lazy: async () => {
              const { InventoryList } =
                await import("./inventory/inventory-list");
              return { element: <InventoryList kind="materials" /> };
            },
          },
          {
            path: "inventory/materials/:id",
            lazy: async () => {
              const { MaterialDetail } =
                await import("./inventory/material-detail");
              return { element: <MaterialDetail /> };
            },
          },
          {
            path: "inventory/movements",
            lazy: async () => {
              const { MovementsPage } =
                await import("./inventory/movements-page");
              return { element: <MovementsPage /> };
            },
          },
          { path: "leaves", element: <LeavesPage /> },
          { path: "leaves/:id", element: <LeaveDetailPage /> },
          {
            path: "map",
            element: <MapRoute />,
          },
          { path: "settings/failure-codes", element: <FailureCodeAdminPage /> },
          { path: "profile", element: <ProfilePage /> },
          { path: "notifications", element: <AccountNotificationsPage /> },
          { path: "reports", element: <ReportsPage /> },
          { path: "shifts", element: <ShiftsPage /> },
          {
            path: "teams",
            element: (
              <DetailListLayout title="Ekip detayı">
                <TeamsPage />
              </DetailListLayout>
            ),
            children: [{ path: ":id", element: <TeamDetailPage /> }],
          },
          {
            path: "workforce-users",
            element: (
              <DetailListLayout title="Personel detayı">
                <WorkforceUsersPage />
              </DetailListLayout>
            ),
            children: [{ path: ":id", element: <WorkforceUserDetailPage /> }],
          },
          {
            path: "work-orders",
            element: (
              <DetailListLayout title="İş emri detayı">
                <WorkOrdersPage />
              </DetailListLayout>
            ),
            children: [{ path: ":id", element: <WorkOrderDetailPage /> }],
          },
          {
            path: "*",
            element: <NotFoundPage />,
          },
        ],
      },
    ],
  },
]);
