// Signed-out preferences. `ek.loginOnly` skips the landing page and shows just the sign-in form. It follows the
// account like the other settings, and is remembered for the signed-out page on this device when logging out.
import { signedOutKey } from "./account";
import { store } from "./store";

const KEY = "ek.loginOnly";
const saved = store<boolean>(KEY, false, { sync: true });

export const getLoginOnly = () => saved.get() === true;
export const setLoginOnly = (on: boolean) => saved.set(on);
export const useLoginOnly = () => saved.use() === true;

/** Keep the account's choice for the signed-out login screen after logging out. */
export const rememberLoginOnlyForSignedOut = () => localStorage.setItem(signedOutKey(KEY), JSON.stringify(getLoginOnly()));
