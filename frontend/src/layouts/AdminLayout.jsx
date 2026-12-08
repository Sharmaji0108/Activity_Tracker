import DashboardLayout from "./DashboardLayout";

const ADMIN_ROUTE_TITLES = {
  "/admin/dashboard": "Dashboard",
  "/admin/employees": "Employee Management",
  "/admin/tasks": "Task Management",
  "/admin/daily-work": "Daily Work Management",
  "/admin/profile": "Profile",
  "/admin/notes": "Notes",
};

export default function AdminLayout() {
  return (
    <DashboardLayout
      routeTitles={ADMIN_ROUTE_TITLES}
      defaultTitle="Admin Dashboard"
    />
  );
}
