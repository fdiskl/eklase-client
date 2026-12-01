import { lazy, Suspense } from "react";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import { AuthError } from "../lib/api";
import { useUser } from "../lib/queries";
import { ErrorState, Loading } from "../ui/States";
import { Login } from "./Login";
import { Shell } from "./Shell";

// Each feature owns its folder under src/features/<name>/ and default-exports its page from index.tsx.
// Features may use nested <Routes> (paths ending in /*) or search params for their own sub-views.
const Today = lazy(() => import("../features/today"));
const Diary = lazy(() => import("../features/diary"));
const Grades = lazy(() => import("../features/grades"));
const Tests = lazy(() => import("../features/tests"));
const Attendance = lazy(() => import("../features/attendance"));
const Mail = lazy(() => import("../features/mail"));
const Profile = lazy(() => import("../features/profile"));
const More = lazy(() => import("./More"));

const page = (el: React.ReactNode) => <Suspense fallback={<div style={{ padding: 24 }}><Loading /></div>}>{el}</Suspense>;

const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { path: "/", element: page(<Today />) },
      { path: "/diary/*", element: page(<Diary />) },
      { path: "/grades/*", element: page(<Grades />) },
      { path: "/tests/*", element: page(<Tests />) },
      { path: "/attendance/*", element: page(<Attendance />) },
      { path: "/mail/*", element: page(<Mail />) },
      { path: "/profile/*", element: page(<Profile />) },
      { path: "/more", element: page(<More />) },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);

/** Auth gate: /user decides whether we're logged in. */
export default function App() {
  const user = useUser();
  if (user.isPending) return <div style={{ maxWidth: 480, margin: "20vh auto", padding: 24 }}><Loading lines={3} /></div>;
  if (user.isError) {
    if (user.error instanceof AuthError) return <Login />;
    return <div style={{ maxWidth: 520, margin: "20vh auto", padding: 24 }}><ErrorState error={user.error} retry={() => user.refetch()} /></div>;
  }
  return <RouterProvider router={router} />;
}
