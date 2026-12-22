// Who the demo is signed in as. The student needs no login (nothing stored = student), as before the parent demo existed.
// `vecaks…` or `parent…` as the username, or ?mock=parent in the address, switches to the parent.
import { openAccount } from "@/lib/account";
import { setProfile } from "@/lib/api";
import { forgetCache } from "@/lib/persist";

export type Role = "student" | "parent";

const KEY = "ek.mock.role";
/** Set by logout until the next login in this tab, so the login form can be reached. */
const OUT = "ek.mock.signedOut";

export const role = (): Role => (localStorage.getItem(KEY) === "parent" ? "parent" : "student");
export const isSignedOut = () => sessionStorage.getItem(OUT) !== null;

function setRole(r: Role) {
  // The stored child and the cached answers belong to the other account.
  if (r !== role()) {
    setProfile(null);
    void forgetCache();
  }
  if (r === "parent") localStorage.setItem(KEY, r);
  else localStorage.removeItem(KEY);
}

export function login(username: string) {
  setRole(/^(vecaks|parent)/i.test(username.trim()) ? "parent" : "student");
  sessionStorage.removeItem(OUT);
}

export function logout() {
  localStorage.removeItem(KEY);
  sessionStorage.setItem(OUT, "1");
}

/** ?mock=parent / ?mock=student. The parameter is then dropped from the address, so it doesn't undo a later login. */
export function roleFromUrl() {
  const url = new URL(location.href);
  const v = url.searchParams.get("mock");
  if (v !== "parent" && v !== "student") return;
  setRole(v);
  sessionStorage.removeItem(OUT);
  url.searchParams.delete("mock");
  history.replaceState(history.state, "", url);
  openAccount(v);
}
