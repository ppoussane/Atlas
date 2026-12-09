// Badges for challenges won (the ladder is in net/challengeRules.ts): each badge's medal and name, a player's count of
// wins in words, and the strip that shows the count with the badges earned and the next one to earn.

import { num, t } from '../i18n';
import { CHALLENGE_BADGES, nextBadge, topBadge, type ChallengeBadge } from '../net/challengeRules';

/** Each badge's name (whole: "Gold" alone is a paint colour, with a Persian name of its own). */
export const BADGE_NAMES: Record<ChallengeBadge['id'], string> = {
  bronze: t('Bronze badge'),
  silver: t('Silver badge'),
  gold: t('Gold badge'),
  platinum: t('Platinum badge'),
  diamond: t('Diamond badge'),
  legend: t('Legend badge'),
};

/** A count of challenges won, in words. */
export const winsText = (wins: number): string => t(wins === 1 ? '{n} challenge won' : '{n} challenges won', { n: wins });

/** A badge's name with the wins it takes, for a medal's tooltip. */
const badgeTitle = (b: ChallengeBadge): string => t(b.wins === 1 ? '{badge}: {n} win' : '{badge}: {n} wins', { badge: BADGE_NAMES[b.id], n: b.wins });

/** Each badge's colours: the medal's face and its rim (and ribbon). */
const COLORS: Record<ChallengeBadge['id'], readonly [string, string]> = {
  bronze: ['#e0975a', '#8a4b1c'],
  silver: ['#dfe5ec', '#77818f'],
  gold: ['#ffd23f', '#b07800'],
  platinum: ['#c4f2ec', '#3f8f86'],
  diamond: ['#a6dcff', '#2b78bd'],
  legend: ['#dcaaff', '#7a2fc0'],
};

/** A badge's medal, drawn in its colours; `dim` greys out one not earned yet. Decorative: say what it is next to it. */
export function BadgeMedal({ badge, size = 22, dim = false }: { badge: ChallengeBadge; size?: number; dim?: boolean }) {
  const [face, rim] = COLORS[badge.id];
  return (
    <svg className={`badge-medal${dim ? ' badge-dim' : ''}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5.6 1.5h4.2l3.3 7.4H8.9z" fill={rim} />
      <path d="M18.4 1.5h-4.2l-3.3 7.4h4.2z" fill={rim} opacity="0.8" />
      <circle cx="12" cy="15" r="7.3" fill={face} stroke={rim} strokeWidth="1.6" />
      <path d="M12 11.1L12.97 13.67L15.71 13.79L13.57 15.51L14.29 18.16L12 16.65L9.71 18.16L10.43 15.51L8.29 13.79L11.03 13.67z" fill={rim} opacity="0.85" />
    </svg>
  );
}

/** The best badge of a player with `wins` counted wins, small, with its name for screen readers (nothing before the first). */
export function TopBadge({ wins, size = 16 }: { wins: number; size?: number }) {
  const badge = topBadge(wins);
  if (!badge) return null;
  const label = `${BADGE_NAMES[badge.id]}${t(' · ')}${winsText(wins)}`;
  return (
    <span className="top-badge" title={label} role="img" aria-label={label}>
      <BadgeMedal badge={badge} size={size} />
    </span>
  );
}

/** Every badge in a row, those `wins` has earned in colour and the rest greyed out, each with the wins it takes. */
export function BadgeShelf({ wins }: { wins: number }) {
  return (
    <div className="badge-shelf">
      {CHALLENGE_BADGES.map((b) => (
        <span key={b.id} className={`badge-slot${wins >= b.wins ? ' earned' : ''}`} title={badgeTitle(b)} role="img" aria-label={badgeTitle(b)}>
          <BadgeMedal badge={b} size={28} dim={wins < b.wins} />
          <small>{num(b.wins)}</small>
        </span>
      ))}
    </div>
  );
}

/**
 * The player's own record on the challenges screen: how many they've won, their best badge (or the one just earned,
 * `fresh`, announced), how many wins the next one takes, and every badge.
 */
export function ChallengeRecord({ wins, fresh }: { wins: number; fresh: ChallengeBadge | null }) {
  const top = topBadge(wins);
  const next = nextBadge(wins);
  const more = next ? next.wins - wins : 0;
  return (
    <section className={`challenge-record${fresh ? ' challenge-record-new' : ''}`}>
      <div className="record-head">
        <BadgeMedal badge={top ?? CHALLENGE_BADGES[0]} size={46} dim={!top} />
        <div className="record-text">
          <strong className="record-title">{wins > 0 ? winsText(wins) : t('No challenges won yet')}</strong>
          {fresh ? (
            <span className="record-new" role="status">
              {t('You earned the {badge}!', { badge: BADGE_NAMES[fresh.id] })}
            </span>
          ) : (
            top && <span className="record-badge">{BADGE_NAMES[top.id]}</span>
          )}
          {next && <span className="muted">{t(more === 1 ? '{n} more win for the {badge}' : '{n} more wins for the {badge}', { n: more, badge: BADGE_NAMES[next.id] })}</span>}
        </div>
      </div>
      <BadgeShelf wins={wins} />
    </section>
  );
}
