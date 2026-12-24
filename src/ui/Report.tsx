// Reporting a bug, from the title screen or the pause menu: what went wrong, on which level and with which vehicle, or a
// general topic. An admin answers it (server/src/reports.ts), and the answer comes back as a notification, so it takes an
// account.

import { useEffect, useRef, useState } from 'react';
import { GAME_TITLE } from '../config';
import { BRANDS, brandModels, getCar } from '../game/car/carData';
import { challengeDriveLevel, getLevel, LEVELS, testDriveLevel, trialDriveLevel, type LevelDef } from '../game/levels';
import { t } from '../i18n';
import { api } from '../net/api';
import { myLevels } from '../net/levels';
import { REPORT_MAX, REPORT_MIN } from '../net/reportRules';
import { loadSave } from '../storage';
import { useAccount } from './Account';
import { BugIcon, ChevronIcon, UserIcon } from './icons';
import { errorText, levelName } from './Levels';

/** What a player wrote and hasn't sent yet: kept while the game is open, as leaving the form is one key or tap away. */
let unsent: { userId: number; message: string; general: boolean } | null = null;

/** The level being played and the vehicle picked: what a report is about unless the player says otherwise. */
function playedNow(): { level: LevelDef | null; carId: string } {
  const save = loadSave();
  // (The server doesn't know a level that's still being made in the editor.)
  const level = testDriveLevel() ? null : (trialDriveLevel() ?? challengeDriveLevel()?.def ?? getLevel(save.level));
  return { level, carId: getCar(save.selected).cls.id };
}

export function ReportScreen({
  inRun,
  onBack,
  onAccount,
}: {
  /** A paused run waits behind the form (signing in would end it). */
  inRun: boolean;
  onBack: () => void;
  onAccount: () => void;
}) {
  const { account } = useAccount();
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onBack();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  return (
    <div className="overlay overlay-garage">
      <div className={`garage report${account && !sent ? ' report-writing' : ''}`}>
        <header className="garage-head">
          <button className="btn btn-ghost btn-back" onClick={onBack}>
            <ChevronIcon dir="left" /> {t('Back')}
          </button>
          <h2>
            <BugIcon /> {t('Report a bug')}
          </h2>
          <span />
        </header>

        <div className="report-body">
          {!account && (
            <div className="board-note">
              <p>{t('Sign in to report a bug: the answer comes to your notifications.')}</p>
              {inRun ? (
                <p>{t('You can sign in from the main menu after this run.')}</p>
              ) : (
                <button className="btn btn-small btn-primary" onClick={onAccount}>
                  <UserIcon size={18} /> {t('Sign in')}
                </button>
              )}
            </div>
          )}
          {account && !sent && <ReportForm key={account.user.id} userId={account.user.id} onSent={() => setSent(true)} />}
          {account && sent && (
            <div className="board-note" role="status">
              <p>
                <strong>{t('Thank you! Your report has been sent.')}</strong>
              </p>
              <p>{t('The answer will come to your notifications.')}</p>
              <div className="report-next">
                <button className="btn btn-small" onClick={() => setSent(false)}>
                  {t('Report another bug')}
                </button>
                <button className="btn btn-small btn-primary" onClick={onBack} autoFocus>
                  {t('Back')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ReportForm({ userId, onSent }: { userId: number; onSent: () => void }) {
  const [played] = useState(playedNow);
  const kept = unsent?.userId === userId && unsent.message ? unsent : null;
  /** Not about a level or a vehicle: the menus for them go. */
  const [general, setGeneral] = useState(kept?.general ?? false);
  const [levelId, setLevelId] = useState(played.level?.id ?? '');
  const [carId, setCarId] = useState(played.carId);
  const [message, setMessage] = useState(kept?.message ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);

  const mine = myLevels();
  // A level driven from a link or for a challenge may not be one of the player's own.
  const listed = !played.level || [...LEVELS, ...mine].some((l) => l.id === played.level!.id);

  const pickTopic = (isGeneral: boolean) => {
    setGeneral(isGeneral);
    unsent = { userId, message, general: isGeneral };
  };

  const send = async () => {
    const text = message.trim();
    if ([...text].length < REPORT_MIN) {
      setError(t('Say what went wrong in a few words.'));
      box.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.reportBug({ levelId: general ? null : levelId || null, carId: general ? null : carId || null, message: text });
      unsent = null;
      onSent();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <form
      className={`report-form${general ? ' report-general' : ''}`}
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <div className="segmented report-wide" role="radiogroup" aria-label={t('What is it about?')}>
        <button type="button" role="radio" aria-checked={!general} className={general ? '' : 'on'} onClick={() => pickTopic(false)}>
          {t('A level, car or bike')}
        </button>
        <button type="button" role="radio" aria-checked={general} className={general ? 'on' : ''} onClick={() => pickTopic(true)}>
          {t('General topic')}
        </button>
      </div>
      {!general && (
        <>
          <label className="field">
            <span>{t('Level')}</span>
            <select value={levelId} onChange={(e) => setLevelId(e.target.value)}>
              <option value="">{t('Not about a level')}</option>
              {!listed && <option value={played.level!.id}>{levelName(played.level!)}</option>}
              <optgroup label={t(GAME_TITLE)}>
                {LEVELS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {levelName(l)}
                  </option>
                ))}
              </optgroup>
              {mine.length > 0 && (
                <optgroup label={t("Players'")}>
                  {mine.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          <label className="field">
            <span>{t('Car or bike')}</span>
            <select value={carId} onChange={(e) => setCarId(e.target.value)}>
              <option value="">{t('Not about a car or bike')}</option>
              {BRANDS.map((b) => (
                <optgroup key={b.id} label={t(b.name)}>
                  {brandModels(b.id).map((c) => (
                    <option key={c.cls.id} value={c.cls.id}>
                      {t(c.body.name)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        </>
      )}
      <label className="field report-wide report-message">
        <span>{t('What went wrong?')}</span>
        <textarea
          ref={box}
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            setError(null);
            unsent = { userId, message: e.target.value, general };
          }}
          placeholder={t('What happened, and what were you doing just before it?')}
          rows={4}
          maxLength={REPORT_MAX}
          // (Empty, it's written like the page: the example's direction isn't looked at.)
          dir={message ? 'auto' : undefined}
        />
      </label>
      {error && (
        <p className="form-error report-wide" role="alert">
          {error}
        </p>
      )}
      <small className="field-hint">{t('Your username and which phone or browser you play on are sent along.')}</small>
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? '…' : t('Send report')}
      </button>
    </form>
  );
}
