// What a bug report may be (ui/Report.tsx sends them, server/src/routes/race-reports.ts takes them): shared by the game
// and the server.

/** Characters it takes to say what went wrong, at least and at most. */
export const REPORT_MIN = 5;
export const REPORT_MAX = 1000;
/** Bugs a player may report in an hour. */
export const REPORTS_PER_HOUR = 10;
