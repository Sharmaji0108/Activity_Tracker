import { Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./components/ProtectedRoute";
import { getDashboardPathForRole, useAuth } from "./context/AuthContext";
import AdminLayout from "./layouts/AdminLayout";
import EmployeeLayout from "./layouts/EmployeeLayout";
import AdminDashboard from "./pages/AdminDashboard";
import DailyWork from "./pages/DailyWork";
import EmployeeDashboard from "./pages/EmployeeDashboard";
import Employees from "./pages/Employees";
import Login from "./pages/Login";
import Notes from "./pages/Notes";
import Profile from "./pages/Profile";
import TaskDetails from "./pages/TaskDetails";
import Tasks from "./pages/Tasks";

function RootRedirect() {
  const { isAuthenticated, role, loading } = useAuth();

  if (loading) {
    return (
      <div className="page-loader">
        <div className="spinner" aria-hidden="true" />
        <span>Loading...</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={getDashboardPathForRole(role)} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<Login />} />

      <Route element={<ProtectedRoute allowedRoles={["ADMIN"]} />}>
        <Route element={<AdminLayout />}>
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/admin/employees" element={<Employees />} />
          <Route path="/admin/tasks" element={<Tasks />} />
          <Route path="/admin/tasks/:taskId" element={<TaskDetails />} />
          <Route path="/admin/daily-work" element={<DailyWork />} />
          <Route path="/admin/profile" element={<Profile />} />
          <Route path="/admin/notes" element={<Notes />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={["END_USER"]} />}>
        <Route element={<EmployeeLayout />}>
          <Route path="/employee/dashboard" element={<EmployeeDashboard />} />
          <Route path="/employee/tasks" element={<Tasks />} />
          <Route path="/employee/tasks/:taskId" element={<TaskDetails />} />
          <Route path="/employee/daily-work" element={<DailyWork />} />
          <Route path="/employee/profile" element={<Profile />} />
          <Route path="/employee/notes" element={<Notes />} />
        </Route>
      </Route>

      <Route path="*" element={<RootRedirect />} />
    </Routes>
  );
}
