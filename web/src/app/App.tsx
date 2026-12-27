import { useQueryClient } from "@tanstack/react-query";
import { Suspense, useEffect, useState } from "react";
import { createBrowserRouter, Navigate, RouterProvider, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { AuthError, getProfile } from "../lib/api";
import { isParentUser, profileKey } from "../lib/children";
import { forgetCache } from "../lib/persist";
import { resolveDbConsent, useDbConsent } from "../lib/privacy";
import { useUser } from "../lib/queries";
import { stopSync, syncPrefs } from "../lib/sync";
import { getAppearance, LANDING_THEME, setAppearance } from "../lib/theme";
import { ErrorState, Loading } from "../ui/States";
import { ChooseChild } from "./ChooseChild";
import { DbConsentPrompt } from "./DbConsent";
import { isLegalPath } from "./legalLinks";
import { Login } from "./Login";
import { preloadable } from "../lib/preloadable";
import { startPage } from "./nav";
import { ROUTES, warmUp } from "./preload";
import { Shell } from "./Shell";

// Each feature owns its folder under src/features/<name>/ and default-exports its page from index.tsx.
// Features may use nested <Routes> (paths ending in /*) or search params for their own sub-views.
// The imports live in preload.ts so preloading and rendering share them.
const Today = ROUTES["/"].page;
const Diary = ROUTES["/diary"].page;
const Grades = ROUTES["/grades"].page;
const Tests = ROUTES["/tests"].page;
const Attendance = ROUTES["/attendance"].page;
const Mail = ROUTES["/mail"].page;
const Profile = ROUTES["/profile"].page;
const News = ROUTES["/news"].page;
const More = ROUTES["/more"].page;

const page = (el: React.ReactNode) => <Suspense fallback={<div style={{ padding: 24 }}><Loading /></div>}>{el}</Suspense>;

/** "/" is Today, except when the app is opened there and the user chose another first page (only then is the key "default"). */
function Home() {
  const { key, search, hash } = useLocation();
  const start = startPage();
  return key === "default" && !search && !hash && start !== "/" ? <Navigate to={start} replace /> : <Today />;
}

const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { path: "/", element: page(<Home />) },
      { path: "/diary/*", element: page(<Diary />) },
      { path: "/grades/*", element: page(<Grades />) },
      { path: "/tests/*", element: page(<Tests />) },
      { path: "/attendance/*", element: page(<Attendance />) },
      { path: "/mail/*", element: page(<Mail />) },
      { path: "/profile/*", element: page(<Profile />) },
      { path: "/news", element: page(<News />) },
      { path: "/more", element: page(<More />) },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);

const Legal = preloadable(() => import("./Legal").then((m) => m.default));
export const preloadLegal = () => Legal.preload().catch(() => {});

export default function App() {
  // The privacy policy and terms are public: shown before (and without) the sign-in check. Links to them load the page anew.
  const path = window.location.pathname;
  if (isLegalPath(path)) return <Suspense fallback={<div className="min-h-dvh bg-background" />}><Legal path={path} /></Suspense>;
  return <Gate />;
}

/** Auth gate: /user decides whether we're logged in. */
function Gate() {
  const user = useUser();
  const qc = useQueryClient();
  const consent = useDbConsent();
  const [checkingConsent, setCheckingConsent] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const loggedIn = user.isSuccess;
  // Resolve an account-saved choice before asking; a local only choice is enough for this device.
  useEffect(() => {
    if (!loggedIn || consent.decided) {
      setCheckingConsent(false);
      setConsentChecked(consent.decided);
      return;
    }
    setCheckingConsent(true);
    setConsentChecked(false);
    let active = true;
    void resolveDbConsent().then(() => {
      if (active) {
        setConsentChecked(true);
        setCheckingConsent(false);
      }
    });
    return () => { active = false; };
  }, [loggedIn, consent.decided]);
  const needsConsent = loggedIn && !consent.decided && !checkingConsent && consentChecked;
  // A parent must pick a child first: without one E-klase answers for an old, archived profile.
  const choosing = isParentUser(user.data) && !getProfile();
  const shown = user.data && !choosing ? profileKey(user.data) : null;
  const signedOut = user.error instanceof AuthError;
  // No session: drop the stored grades and mail with it (keeping the user entry, which holds this error).
  useEffect(() => {
    if (!signedOut) return;
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "user" });
    void forgetCache();
  }, [signedOut, qc]);
  // Logged in (again, or as another profile): fetch this page's data, then warm the rest in the background.
  useEffect(() => {
    if (loggedIn && shown && consent.decided) void warmUp(qc, window.location.pathname);
  }, [loggedIn, shown, consent.decided, qc]);
  // Keep the landing-page choice through account-switch reloads. A saved account appearance wins; a new account
  // keeps the landing choice, and syncs it only if preference sync was approved.
  useEffect(() => {
    if (!loggedIn || !consent.decided) {
      stopSync();
      return;
    }

    const landingTheme = sessionStorage.getItem(LANDING_THEME);
    if (!consent.prefs) {
      stopSync();
      if (landingTheme) {
        sessionStorage.removeItem(LANDING_THEME);
        setAppearance({ theme: landingTheme });
      }
      return;
    }

    let active = true;
    void syncPrefs().then((hasSavedAppearance) => {
      if (!active || !landingTheme || hasSavedAppearance === null) return;
      sessionStorage.removeItem(LANDING_THEME);
      if (hasSavedAppearance) {
        if (getAppearance().theme !== landingTheme) {
          toast("Kontā saglabātā tēma ir atjaunota.", {
            action: { label: "Lietot izvēlēto", onClick: () => setAppearance({ theme: landingTheme }) },
          });
        }
      } else {
        setAppearance({ theme: landingTheme });
      }
    });
    return () => { active = false; };
  }, [loggedIn, consent.decided, consent.prefs]);
  if (user.isPending) return <div style={{ maxWidth: 480, margin: "20vh auto", padding: 24 }}><Loading lines={3} /></div>;
  if (user.isError) {
    if (user.error instanceof AuthError) return <Login />;
    return <div style={{ maxWidth: 520, margin: "20vh auto", padding: 24 }}><ErrorState error={user.error} retry={() => user.refetch()} /></div>;
  }
  if (needsConsent) return <DbConsentPrompt />;
  if (choosing) return <ChooseChild />;
  return <RouterProvider router={router} />;
}
