// What the game keeps about its players, why and for how long. Cafe Bazaar and Myket want this in the app itself, easy to
// find, and accepted with a tap before an account is made. Anyone can read it, with or without an account.
//
// Keep it true: what's stored is in server/migrations (deleting an account keeps the rows whose user_id is SET NULL), and
// guests' runs go after GUEST_RUN_MS (server/src/routes/race.ts). On the server itself, not in this repo: the web server's
// access log and the nightly backups are kept for 14 days, MySQL's binary log for 30.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../i18n';
import { tx } from '../i18n/react';
import { canPush } from '../net/push';
import { ChevronIcon } from './icons';

const PARTS: { title: string; text: string }[] = [
  {
    title: t('Without an account'),
    text: t(
      'Your coins, cars and records stay on this device. Each run also goes to the server, under a random number instead of a name, so its coins can join an account you make later. It is deleted after 90 days.',
    ),
  },
  {
    title: t('Your account'),
    text: t(
      'Your username, which other players see; your password, kept so that nobody can read it, not even us; and your coins, cars, records, levels and challenges, so you have them on every device. We also keep when you last played.',
    ),
  },
  {
    title: t('Mobile number'),
    text: t(
      "Only if you give it, and only to send you a new password if you forget yours. Only the game's admins see it. You can remove it from your account in the account settings.",
    ),
  },
  {
    title: t('Bug reports'),
    text: t("With your report we also get your phone's model and the versions of its system and browser, to find the cause."),
  },
  {
    title: t('Buying coins'),
    text: t("You pay in the app store, so we don't see your card or bank account. We keep which pack you bought and the purchase's number, to give you your coins."),
  },
  // (Alerts while the game is closed: the website has them, the store apps don't.)
  ...(canPush()
    ? [
        {
          title: t('Alerts on this device'),
          text: t("If you turn them on, your browser's maker (Google, say) passes them on, encrypted: it can't read them."),
        },
      ]
    : []),
  {
    title: t('On the server'),
    text: t(
      "Everything is sent encrypted (HTTPS). The server notes the internet address (IP) of each visit, to keep abuse out, and deletes it after 14 days. The game has no ads, and we don't sell your data or give it to anyone.",
    ),
  },
  {
    title: t('Deleting your account'),
    text: t(
      "Ask us in “Report a bug”, under “General topic”: we delete your account with everything in it, and within a month it's gone from our backups too. Only the records of payments and your reports about other players' levels stay, without your name.",
    ),
  },
];

/** The way to the privacy text: a link that opens it over the screen, so what's typed in a form under it stays. */
export function PrivacyLink({ text = t('Privacy') }: { text?: string }) {
  const [open, setOpen] = useState(false);
  const link = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={link} type="button" className="link-btn" onClick={() => setOpen(true)}>
        {text}
      </button>
      {open &&
        createPortal(
          <PrivacyCard
            onClose={() => {
              setOpen(false);
              link.current?.focus();
            }}
          />,
          document.querySelector('.app') ?? document.body,
        )}
    </>
  );
}

/** Right above the button that makes an account: tapping that button accepts the privacy text. (Not a hint: those hide on short screens.) */
export function PrivacyConsent() {
  return <p className="privacy-consent">{tx('By tapping “Create account” you accept the {privacy}.', { privacy: <PrivacyLink text={t('privacy terms')} /> })}</p>;
}

function PrivacyCard({ onClose }: { onClose: () => void }) {
  const text = useRef<HTMLDivElement>(null);

  // The text takes the focus, so the arrow keys scroll it.
  useEffect(() => text.current?.focus(), []);

  // Escape (Android's back button too) closes the card, before the screen behind it hears of it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className="overlay overlay-dim">
      <div className="card card-privacy" role="dialog" aria-modal="true" aria-labelledby="privacy">
        <div className="card-head">
          <button type="button" className="btn btn-ghost btn-back" onClick={onClose}>
            <ChevronIcon dir="left" /> {t('Back')}
          </button>
          <h2 id="privacy">{t('Privacy')}</h2>
        </div>
        <div ref={text} className="privacy-text" tabIndex={-1}>
          <p>{t('What Jaddeh keeps about you, why, and for how long:')}</p>
          {PARTS.map((p) => (
            <section key={p.title}>
              <h3>{p.title}</h3>
              <p>{p.text}</p>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
