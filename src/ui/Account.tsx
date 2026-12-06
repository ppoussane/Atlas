import { useEffect, useRef, useState, type FormEvent } from 'react';
import { sound } from '../game/audio/sound';
import { api, ApiFailure } from '../net/api';
import { isFresh } from '../net/progress';
import { currentAccount, onAccountChange } from '../net/session';
import { onSyncState, signIn, signInWithCode, signOut, syncNow, syncState, type SyncState } from '../net/sync';
import type { CodeChannel } from '../net/types';
import { digits, t } from '../i18n';
import { tx } from '../i18n/react';
import { guestProgress } from '../storage';
import { ChevronIcon, CloudIcon, TrophyIcon, UserIcon } from './icons';

/** The sync state in a few words, for the account screen and the title screen's account button. */
export const SYNC_TEXT: Record<SyncState, string> = {
  guest: t('Playing as a guest'),
  syncing: t('Saving to your account…'),
  saved: t('Progress saved to your account'),
  offline: t("Offline: your progress is saved when you're back online"),
  error: t("Couldn't save just now: trying again soon"),
};

export function useAccount() {
  const [account, setAccount] = useState(currentAccount);
  const [sync, setSync] = useState(syncState);
  useEffect(() => onAccountChange(setAccount), []);
  useEffect(() => onSyncState(setSync), []);
  return { account, sync };
}

const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * How a guest signs in: a code by text message to their mobile number, first and foremost. Email codes are for
 * players without an Iranian mobile number (texts go to those only), and a password for accounts made with one
 * before codes came in. New accounts are made with a code only.
 */
type Method = 'email' | 'sms' | 'password';
type CodeStep = 'address' | 'code' | 'username';

const errorText = (err: unknown): string => (err instanceof ApiFailure ? err.message : t('Something went wrong. Try again.'));

export function AccountScreen({ onBack, onLeaderboard }: { onBack: () => void; onLeaderboard: () => void }) {
  const { account, sync } = useAccount();
  const [method, setMethod] = useState<Method>('sms');
  /** A code is on its way: the other ways to sign in wait until "Change" goes back. */
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const hasGuestProgress = !isFresh(guestProgress());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack, busy]);

  const leave = async () => {
    setBusy(true);
    await signOut();
    setBusy(false);
  };

  return (
    <div className="overlay overlay-dim">
      <div className="card card-account">
        <div className="card-head">
          <button className="btn btn-ghost btn-back" onClick={onBack} disabled={busy}>
            <ChevronIcon dir="left" /> {t('Back')}
          </button>
        </div>

        {account ? (
          <>
            <div className="account-badge">
              <UserIcon size={34} />
            </div>
            <h2 className="account-name">{account.user.username}</h2>
            <p className={`sync-line sync-${sync}`}>
              <CloudIcon /> {SYNC_TEXT[sync]}
            </p>
            {(sync === 'offline' || sync === 'error') && (
              <button className="btn btn-small" onClick={() => void syncNow()}>
                {t('Try again now')}
              </button>
            )}
            <p className="sub">{t('Your cars, upgrades, coins and levels go with your account, on any device. The same account works in Matchday.')}</p>
            <button className="btn btn-primary" onClick={onLeaderboard} disabled={busy}>
              <TrophyIcon /> {t('Leaderboard')}
            </button>
            <button className="btn btn-ghost" onClick={() => void leave()} disabled={busy}>
              {t('Sign out')}
            </button>
            <p className="hint">{t('Signing out keeps your progress in your account. This device then starts a new guest game.')}</p>
          </>
        ) : (
          <div className="account-form">
            <h2>{t('Sign in or sign up')}</h2>
            <p className="sub">{t('Save your cars and coins, play on any device, make levels and race other players on the leaderboards.')}</p>
            {method === 'password' ? (
              <PasswordForm key="password" busy={busy} setBusy={setBusy} />
            ) : (
              <CodeForm key={method} channel={method} busy={busy} setBusy={setBusy} onCodeSent={setCodeSent} />
            )}
            {hasGuestProgress && <p className="hint">{t('The coins, cars and levels you have now are added to your account.')}</p>}
            {(method === 'password' || !codeSent) && (
              <div className="account-alt">
                {method !== 'sms' && (
                  <button type="button" className="link-btn" disabled={busy} onClick={() => setMethod('sms')}>
                    {t('Sign in with your mobile number')}
                  </button>
                )}
                {method === 'sms' && (
                  <button type="button" className="link-btn" disabled={busy} onClick={() => setMethod('email')}>
                    {t('No Iranian mobile number? Use your email')}
                  </button>
                )}
                {method !== 'password' && (
                  <button type="button" className="link-btn" disabled={busy} onClick={() => setMethod('password')}>
                    {t('Made your account with a password? Sign in with it')}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Signing in or up with a one-time code sent to an email address or a mobile number. */
function CodeForm({ channel, busy, setBusy, onCodeSent }: { channel: CodeChannel; busy: boolean; setBusy: (b: boolean) => void; onCodeSent: (sent: boolean) => void }) {
  const [step, setStep] = useState<CodeStep>('address');
  const [address, setAddress] = useState('');
  const [sentTo, setSentTo] = useState('');
  /** Goes back with the code: only this device has it. */
  const [challenge, setChallenge] = useState('');
  const [code, setCode] = useState('');
  const [username, setUsername] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
  }, [step]);

  useEffect(() => onCodeSent(step !== 'address'), [step, onCodeSent]);

  useEffect(() => {
    if (resendAt <= now) return;
    const t = setTimeout(() => setNow(Date.now()), 500);
    return () => clearTimeout(t);
  }, [resendAt, now]);

  const send = async () => {
    const to = address.trim();
    if (channel === 'email' && !EMAIL_RE.test(to)) return setError(t('Enter your email address, like name@example.com.'));
    if (channel === 'sms' && to.replace(/\D/g, '').length < 10 && to.replace(/[^۰-۹٠-٩]/g, '').length < 10) return setError(t('Enter your mobile number, like 0912 345 6789.'));
    setBusy(true);
    setError(null);
    try {
      const sent = await api.sendCode(channel, to);
      setSentTo(sent.to);
      setChallenge(sent.challenge);
      setCode('');
      setResendAt(Date.now() + sent.resendIn * 1000);
      setNow(Date.now());
      setStep('code');
    } catch (err) {
      sound.play('denied');
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    const typed = code
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/\D/g, '');
    if (typed.length !== 6) return setError(t('Enter the 6-digit code.'));
    const name = username.trim();
    if (step === 'username' && !USERNAME_RE.test(name)) return setError(t('Usernames are 3 to 20 English letters, digits or underscores.'));
    setBusy(true);
    setError(null);
    try {
      await signInWithCode({
        channel,
        to: sentTo,
        code: typed,
        challenge,
        ...(step === 'username' ? { username: name } : {}),
      });
      sound.play('upgrade');
    } catch (err) {
      if (err instanceof ApiFailure && err.code === 'username_required') {
        setStep('username');
      } else {
        sound.play('denied');
        if (err instanceof ApiFailure && err.code === 'code_expired') setStep('address');
        setError(errorText(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    void (step === 'address' ? send() : verify());
  };

  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));
  return (
    <form onSubmit={submit} noValidate className="code-form">
      {step === 'address' && (
        <label className="field">
          <span>{channel === 'email' ? t('Email address') : t('Mobile number')}</span>
          <input
            ref={input}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            type={channel === 'email' ? 'email' : 'tel'}
            inputMode={channel === 'email' ? 'email' : 'tel'}
            autoComplete={channel === 'email' ? 'email' : 'tel'}
            autoCapitalize="none"
            spellCheck={false}
            placeholder={channel === 'email' ? 'name@example.com' : digits('0912 345 6789')}
            maxLength={channel === 'email' ? 190 : 24}
            dir="ltr"
            disabled={busy}
          />
        </label>
      )}
      {step !== 'address' && (
        <>
          <p className="code-sent">
            {tx(channel === 'email' ? 'We emailed a code to {to}' : 'We texted a code to {to}', {
              to: <strong dir="ltr">{channel === 'sms' ? digits(sentTo) : sentTo}</strong>,
            })}{' '}
            <button type="button" className="link-btn" disabled={busy} onClick={() => (setStep('address'), setError(null))}>
              {t('Change')}
            </button>
          </p>
          <label className="field">
            <span>{t('6-digit code')}</span>
            <input
              ref={step === 'code' ? input : undefined}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              className="code-input"
              maxLength={12}
              dir="ltr"
              disabled={busy || step === 'username'}
            />
          </label>
        </>
      )}
      {step === 'username' && (
        <label className="field">
          <span>{t('Pick a username for your new account')}</span>
          <input
            ref={input}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={20}
            dir="ltr"
            disabled={busy}
          />
        </label>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn-primary" type="submit" disabled={busy}>
        {busy ? t('One moment…') : step === 'address' ? t('Send me a code') : step === 'code' ? t('Sign in') : t('Create account')}
      </button>
      {step === 'code' && (
        <button type="button" className="link-btn" disabled={busy || wait > 0} onClick={() => void send()}>
          {wait > 0 ? t('Send a new code in {s} s', { s: wait }) : t('Send a new code')}
        </button>
      )}
      {step === 'address' && <p className="hint">{t('New here? The code makes your account. No password to remember.')}</p>}
      {step === 'username' && <p className="hint">{t('Your username is shown on the leaderboards. Only English letters, digits and _ are allowed.')}</p>}
    </form>
  );
}

/** Signing in to an account made with a username and password, before sign-in codes. New accounts use a code. */
function PasswordForm({ busy, setBusy }: { busy: boolean; setBusy: (b: boolean) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);

  useEffect(() => {
    first.current?.focus();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const name = username.trim();
    if (!name || !password) return setError(t('Enter your username and password.'));
    setBusy(true);
    setError(null);
    try {
      await signIn('login', name, password);
      sound.play('upgrade');
      setPassword('');
    } catch (err) {
      sound.play('denied');
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="code-form">
      <label className="field">
        <span>{t('Username')}</span>
        <input
          ref={first}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={20}
          dir="ltr"
          disabled={busy}
        />
      </label>
      <label className="field">
        <span>{t('Password')}</span>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" maxLength={200} dir="ltr" disabled={busy} />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn-primary" type="submit" disabled={busy}>
        {busy ? t('One moment…') : t('Sign in')}
      </button>
    </form>
  );
}
