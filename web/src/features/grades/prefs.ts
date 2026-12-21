// Grades preferences. The weighted average is the main one wherever a subject has weighted grades; the plain mean of
// the same grades is shown (in the secondary place) only when this is on. Follows the account.
import { store } from "../../lib/store";

const showPlain = store<boolean>("ek.plainAvg", false, { sync: true });
export const useShowPlainAvg = showPlain.use;
export const setShowPlainAvg = showPlain.set;
