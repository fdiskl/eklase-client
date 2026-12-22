// Blocks beyond the original Today modules. See layout/types.ts for the BlockDef contract.
import type { BlockDef } from "../layout/types";
import { ATTENDANCE_BLOCK } from "./attendance";
import { AVERAGES_BLOCK } from "./averages";
import { MAIL_BLOCK } from "./mail";
import { CHANGES_BLOCK } from "./changes";
import { COUNTDOWN_BLOCK } from "./countdown";
import { FOCUS_BLOCK } from "./focus";
import { LINKS_BLOCK } from "./simple";
import { CLOCK_BLOCK, WEEK_BLOCK } from "./time";
import { NOTE_BLOCK, TODO_BLOCK } from "./widgets";

export const EXTRA_BLOCKS: BlockDef[] = [MAIL_BLOCK, AVERAGES_BLOCK, ATTENDANCE_BLOCK, TODO_BLOCK, NOTE_BLOCK, CHANGES_BLOCK, COUNTDOWN_BLOCK, FOCUS_BLOCK, CLOCK_BLOCK, WEEK_BLOCK, LINKS_BLOCK];
