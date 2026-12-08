import DashboardLayout from "./DashboardLayout";

const EMPLOYEE_ROUTE_TITLES = {
  "/employee/dashboard": "Dashboard",
  "/employee/tasks": "My Tasks",
  "/employee/daily-work": "My Daily Work",
  "/employee/profile": "Profile",
  "/employee/notes": "Notes",
};

export default function EmployeeLayout() {
  return (
    <DashboardLayout
      routeTitles={EMPLOYEE_ROUTE_TITLES}
      defaultTitle="Employee Dashboard"
    />
  );
}
