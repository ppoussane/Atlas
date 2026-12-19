// Sharing from the game: a level its maker made, and a run's result (any player). The links are in links.ts.

import { useEffect, useState, type MouseEvent } from 'react';
import { t } from '../i18n';
import { share } from '../links';
import { ShareIcon } from './icons';

/** The message sent with a player's own level. */
export const levelShareText = (name: string): string => t('I made the level “{name}” in Jaddeh. Give it a try!', { name });

/** The message sent with a run's result, its stars first. */
export function runShareText(level: string, distance: number, stars: number): string {
  const text = t('I drove {n} m in {level} in Jaddeh. Can you go further?', { n: distance, level });
  return stars > 0 ? `${'⭐'.repeat(stars)} ${text}` : text;
}

/**
 * Shares a message and link with the phone's share sheet. Without one the link is copied, and the button says so
 * for a moment; where even that fails, the link is shown to copy by hand.
 */
export function ShareButton({
  text,
  url,
  label = t('Share'),
  className = '',
  iconOnly = false,
}: {
  /** Asked for when the button is pressed. */
  text: () => string;
  url: () => string;
  label?: string;
  className?: string;
  /** Just the icon (the label is then its accessible name). */
  iconOnly?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2600);
    return () => clearTimeout(timer);
  }, [copied]);

  const click = async (e: MouseEvent) => {
    e.stopPropagation(); // inside a list row, sharing doesn't pick the level
    const link = url();
    const result = await share(text(), link);
    if (result === 'copied') setCopied(true);
    else if (result === 'failed') window.prompt(t('Copy this link and send it:'), link);
  };

  return (
    <button type="button" className={`btn btn-share ${className}`} onClick={(e) => void click(e)} aria-label={iconOnly ? label : undefined} title={iconOnly ? label : undefined}>
      <ShareIcon size={16} />
      {(copied || !iconOnly) && <span>{copied ? t('Link copied') : label}</span>}
    </button>
  );
}
