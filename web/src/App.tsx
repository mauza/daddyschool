import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { useAuth } from "./lib/auth";
import { Shell, type NavItemDef } from "./components/Shell";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Dashboard from "./pages/Dashboard";
import Lessons from "./pages/Lessons";
import LessonView from "./pages/LessonView";
import Assignments from "./pages/Assignments";
import AssignmentView from "./pages/AssignmentView";
import QuizPlayer from "./pages/QuizPlayer";
import Progress from "./pages/Progress";
import Roster from "./pages/teacher/Roster";
import StudentDetail from "./pages/teacher/StudentDetail";
import AdminSchools from "./pages/admin/Schools";
import AdminUsers from "./pages/admin/Users";

function RequireAuth({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  return <>{children}</>;
}

const studentNav: NavItemDef[] = [
  { to: "/", label: "Home", end: true },
  { to: "/lessons", label: "Lessons" },
  { to: "/assignments", label: "Assignments" },
  { to: "/progress", label: "Progress" },
];

function StudentApp() {
  return (
    <Shell nav={studentNav}>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/lessons" element={<Lessons />} />
        <Route path="/lessons/:id" element={<LessonView />} />
        <Route path="/assignments" element={<Assignments />} />
        <Route path="/assignments/:id" element={<AssignmentView />} />
        <Route path="/quizzes/:id" element={<QuizPlayer />} />
        <Route path="/progress" element={<Progress />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}

const teacherNav: NavItemDef[] = [{ to: "/", label: "Students", end: true }];

function TeacherApp() {
  return (
    <Shell nav={teacherNav}>
      <Routes>
        <Route path="/" element={<Roster />} />
        <Route path="/students/:id" element={<StudentDetail />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}

const adminNav: NavItemDef[] = [
  { to: "/", label: "Schools", end: true },
  { to: "/users", label: "Users" },
];

function AdminApp() {
  return (
    <Shell nav={adminNav}>
      <Routes>
        <Route path="/" element={<AdminSchools />} />
        <Route path="/users" element={<AdminUsers />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}

function RoleApp() {
  const { user } = useAuth();
  if (user?.role === "admin") return <AdminApp />;
  if (user?.role === "teacher") return <TeacherApp />;
  return <StudentApp />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route
        path="/*"
        element={
          <RequireAuth>
            <RoleApp />
          </RequireAuth>
        }
      />
    </Routes>
  );
}
