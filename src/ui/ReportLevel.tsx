// Telling the admins that something about a player's level is inappropriate: a flag on it in the lists, a link on a
// shared one, and the card they open. An admin looks at each report (server/src/level-checks.ts). It takes no account:
// guests see the same levels.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../i18n';
import { api, ApiFailure } from '../net/api';
import { LEVEL_REPORT_MAX, LEVEL_REPORT_REASONS, REPORT_MIN, type LevelReportReason } from '../net/reportRules';
import type { RaceLevelInfo } from '../net/types';
import { FlagIcon } from './icons';

const REASONS: Record<LevelReportReason, string> = {
  name: t('Its name'),
  maker: t("Its maker's name"),
  other: t('Something else'),
};

/** The way to report a player's level: just the flag, or (`text`) a link that says so. None on the player's own. */
export function ReportLevel({ info, text = false }: { info: RaceLevelInfo; text?: boolean }) {
  const [open, setOpen] = useState(false);
  const flag = useRef<HTMLButtonElement>(null);
  if (info.mine) return null;
  const label = t('Report “{name}”', { name: info.name });
  return (
    <>
      <button
        ref={flag}
        type="button"
        className={text ? 'link-btn' : 'report-flag'}
        onClick={(e) => {
          e.stopPropagation(); // not picking the level
          setOpen(true);
        }}
        aria-label={label}
        title={label}
      >
        <FlagIcon size={14} />
        {text && t('Report')}
      </button>
      {/* (Over the whole screen: a level's row would hold the card inside it.) */}
      {open &&
        createPortal(
          <ReportCard
            info={info}
            onClose={() => {
              setOpen(false);
              flag.current?.focus();
            }}
          />,
          document.querySelector('.app') ?? document.body,
        )}
    </>
  );
}

function ReportCard({ info, onClose }: { info: RaceLevelInfo; onClose: () => void }) {
  const [reason, setReason] = useState<LevelReportReason | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<'writing' | 'busy' | 'sent'>('writing');
  const card = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => card.current?.focus(), []);

  // Escape closes the card, before the screen behind it hears of it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const send = async () => {
    if (!reason) return;
    const words = reason === 'other' ? message.trim() : '';
    if (reason === 'other' && [...words].length < REPORT_MIN) {
      setError(t("Say what's inappropriate in a few words."));
      box.current?.focus();
      return;
    }
    setState('busy');
    setError(null);
    try {
      await api.reportLevel(info.id, { reason, message: words });
      setState('sent');
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : t('Something went wrong. Try again.'));
      setState('writing');
    }
  };

  return (
    // (For React the card is still inside the level's row: a click here doesn't pick the level.)
    <div className="overlay overlay-dim" onClick={(e) => e.stopPropagation()}>
      <div ref={card} className="card card-report" role="dialog" aria-modal="true" aria-labelledby="report-level" tabIndex={-1}>
        <h2 id="report-level">{t('Report a level')}</h2>
        <p className="sub">
          <strong>{info.name}</strong> {t('by {name}', { name: info.creator.username })}
        </p>
        {state === 'sent' ? (
          <>
            <p className="form-ok" role="status">
              {t('Thank you! Your report has been sent.')}
            </p>
            <button type="button" className="btn btn-primary" onClick={onClose} autoFocus>
              {t('Back')}
            </button>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <div className="field">
              <span>{t("What's inappropriate about it?")}</span>
              <div className="editor-choice" role="radiogroup" aria-label={t("What's inappropriate about it?")}>
                {LEVEL_REPORT_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="radio"
                    aria-checked={reason === r}
                    className={reason === r ? 'on' : ''}
                    onClick={() => {
                      setReason(r);
                      setError(null);
                    }}
                  >
                    {REASONS[r]}
                  </button>
                ))}
              </div>
            </div>
            {reason === 'other' && (
              <label className="field">
                <textarea
                  ref={box}
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    setError(null);
                  }}
                  placeholder={t("Say what's inappropriate in a few words.")}
                  aria-label={t('Something else')}
                  rows={2}
                  maxLength={LEVEL_REPORT_MAX}
                  dir={message ? 'auto' : undefined}
                />
              </label>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="btn-row">
              <button type="submit" className="btn btn-primary" disabled={!reason || state === 'busy'}>
                {state === 'busy' ? '…' : t('Send report')}
              </button>
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                {t('Cancel')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
