// The rules of challenges between players, shared by the game (net/challenges.ts) and the server
// (server/src/challenges.ts): one player dares another to beat their best on a level.

/** Coins the game pays a challenge's winner. Nobody puts coins in: coins can be bought, so stakes would be betting. */
export const CHALLENGE_PRIZE = 300;
/** Hours the challenged player has to beat the target once they accept. */
export const CHALLENGE_HOURS = 24;
/** Days a challenge waits for an answer before it lapses. */
export const CHALLENGE_REQUEST_DAYS = 3;
/** Prizes a player can win in 24 hours, so a few accounts can't farm them (and one at most from the same rival). */
export const CHALLENGE_PRIZES_PER_DAY = 3;
/** Challenges a player may have sent and going at once. */
export const MAX_OPEN_CHALLENGES = 10;
