// What a bug report may be (ui/Report.tsx sends them, server/src/routes/race-reports.ts takes them), and a report about a
// player's level (ui/ReportLevel.tsx, server/src/routes/race-levels.ts): shared by the game and the server.

/** Characters it takes to say what went wrong, at least and at most. */
export const REPORT_MIN = 5;
export const REPORT_MAX = 1000;
/** Bugs a player may report in an hour. */
export const REPORTS_PER_HOUR = 10;

/** What's inappropriate about a player's level: its name, its maker's name, or something else (the report then says what). */
export const LEVEL_REPORT_REASONS = ['name', 'maker', 'other'] as const;
export type LevelReportReason = (typeof LEVEL_REPORT_REASONS)[number];
/** Characters a report about a level may have. */
export const LEVEL_REPORT_MAX = 300;
/** Levels a player may report in an hour (guests: all those on the same connection). */
export const LEVEL_REPORTS_PER_HOUR = 10;
