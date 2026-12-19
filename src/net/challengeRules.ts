// The rules of challenges between players, shared by the game (net/challenges.ts) and the server
// (server/src/challenges.ts): one player dares another to beat their best on a level. Nothing is paid or staked: a win
// counts towards the winner's total of challenges won, and badges come with that total.

/** Hours the challenged player has to beat the target once they accept. */
export const CHALLENGE_HOURS = 24;
/** Days a challenge waits for an answer before it lapses. */
export const CHALLENGE_REQUEST_DAYS = 3;
/**
 * Wins that count in 24 hours, so a few accounts can't farm wins and badges (and one at most against the same rival).
 * A win past that is still a win: it just doesn't add to the total.
 */
export const COUNTED_WINS_PER_DAY = 3;
/** Challenges a player may have sent and going at once. */
export const MAX_OPEN_CHALLENGES = 10;
/** The challenge form suggests players from the 4th letter of a username typed. */
export const PLAYER_SEARCH_MIN = 4;
/** Players suggested at most. */
export const PLAYER_SUGGESTIONS = 6;

/** Badges for challenges won, lowest first: each comes with this many counted wins (the game shows their names). */
export const CHALLENGE_BADGES = [
  { id: 'bronze', wins: 1 },
  { id: 'silver', wins: 5 },
  { id: 'gold', wins: 15 },
  { id: 'platinum', wins: 30 },
  { id: 'diamond', wins: 60 },
  { id: 'legend', wins: 100 },
] as const;

export type ChallengeBadge = (typeof CHALLENGE_BADGES)[number];

/** The best badge `wins` counted wins have earned, or null before the first. */
export function topBadge(wins: number): ChallengeBadge | null {
  let top: ChallengeBadge | null = null;
  for (const b of CHALLENGE_BADGES) if (wins >= b.wins) top = b;
  return top;
}

/** The next badge to earn, or null once they all are. */
export const nextBadge = (wins: number): ChallengeBadge | null => CHALLENGE_BADGES.find((b) => wins < b.wins) ?? null;
