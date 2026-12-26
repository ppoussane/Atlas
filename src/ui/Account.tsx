import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { sound } from '../game/audio/sound';
import { api, ApiFailure } from '../net/api';
import { GoogleCodeError, googleReady, loadGoogle, requestGoogleCode, signInOptions } from '../net/google';
import { isFresh } from '../net/progress';
import { currentAccount, onAccountChange } from '../net/session';
import { lostSignIn, onSyncState, signIn, signInWithCode, signInWithGoogle, signOut, signUp, syncNow, syncState, type SyncState } from '../net/sync';
import type { AccountSettings, GoogleUsernameRequired } from '../net/types';
import { digits, t } from '../i18n';
import { tx } from '../i18n/react';
import { guestProgress } from '../storage';
import { ChevronIcon, CloudIcon, GearIcon, PlayIcon, TrophyIcon, UserIcon } from './icons';
import { PrivacyConsent, PrivacyLink } from './Privacy';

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
/** The shortest password the server takes. */
const PASSWORD_MIN = 8;

/** Enough digits for a mobile number (Persian digits count): the server checks the rest. */
const looksLikePhone = (s: string): boolean => s.replace(/[^0-9۰-۹٠-٩]/g, '').length >= 10;

/** A number as the server keeps it (+98912...), the way Iranians write it (0912...) in a box to edit. */
const localPhone = (phone: string): string => phone.replace(/^\+98(?=9)/, '0');

/**
 * How a guest signs in or up: a username and a password (and a mobile number if they want, for getting back in), or
 * their Google account when the server has it set up. A forgotten password goes to the admins, who send a new one to
 * the number the player gives. Codes by text message show only while the server has them on (SMS_SIGN_IN).
 */
type Method = 'signin' | 'signup' | 'forgot' | 'sms';
type CodeStep = 'address' | 'code' | 'username';
/** A Google account new here, picking its username: the server's ticket, and the Google account's address. */
type GoogleSignup = Pick<GoogleUsernameRequired, 'ticket' | 'email'>;

const errorText = (err: unknown): string => (err instanceof ApiFailure || err instanceof GoogleCodeError ? err.message : t('Something went wrong. Try again.'));

/** The ticket and address in the server's answer to a Google account new here (409 username_required), if that's what `err` is. */
function googleSignup(err: unknown): GoogleSignup | null {
  if (!(err instanceof ApiFailure) || err.code !== 'username_required') return null;
  const { ticket, email } = err.body as Partial<GoogleUsernameRequired>;
  return typeof ticket === 'string' && typeof email === 'string' ? { ticket, email } : null;
}

/**
 * The server's other ways in. Texted codes, when it has them on. "Continue with Google": the server's client id once it
 * has said it offers Google (null until then, or for good), and Google's script, which the button waits for. After a
 * failed load the button works anyway, to say so and try again.
 */
function useSignInOptions(wanted: boolean) {
  const [clientId, setClientId] = useState<string | null>(null);
  const [sms, setSms] = useState(false);
  const [script, setScript] = useState<'loading' | 'ready' | 'failed'>(() => (googleReady() ? 'ready' : 'loading'));
  const load = useCallback(() => {
    if (googleReady()) return setScript('ready');
    setScript('loading');
    loadGoogle().then(
      () => setScript('ready'),
      () => setScript('failed'),
    );
  }, []);
  useEffect(() => {
    if (!wanted) return;
    let open = true;
    void signInOptions().then((o) => {
      if (!open) return;
      setSms(o.sms);
      if (!o.google) return;
      setClientId(o.google);
      load();
    });
    return () => {
      open = false;
    };
  }, [wanted, load]);
  return { clientId, sms, script, load };
}

export function AccountScreen({ onBack, onLeaderboard }: { onBack: () => void; onLeaderboard: () => void }) {
  const { account, sync } = useAccount();
  const [method, setMethod] = useState<Method>('signin');
  /** A code is on its way: the other ways to sign in wait until "Change" goes back. */
  const [codeSent, setCodeSent] = useState(false);
  /** A Google account new here is picking its username: the same. */
  const [signup, setSignup] = useState<GoogleSignup | null>(null);
  /** What went wrong with "Continue with Google", shown under its button. */
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const google = useSignInOptions(!account);
  const hasGuestProgress = !isFresh(guestProgress());
  /** Signed in: the account itself, or its settings (mobile number and password). */
  const [view, setView] = useState<'main' | 'settings'>('main');
  const [settings, setSettings] = useState<AccountSettings | null>(null);

  // Signed in or out: the form starts over (not at a new Google account's username from before).
  const accountId = account?.user.id;
  useEffect(() => {
    setMethod('signin');
    setSignup(null);
    setGoogleError(null);
    setView('main');
    setSettings(null);
    if (!accountId) return;
    // A password an admin set (after a forgotten one): straight to picking their own.
    let open = true;
    api.account().then(
      (s) => {
        if (!open) return;
        setSettings(s);
        if (s.passwordReset) setView('settings');
      },
      (e: unknown) => void lostSignIn(e),
    );
    return () => {
      open = false;
    };
  }, [accountId]);

  /** Back from the settings to the account, or out of the account screen. */
  const back = useCallback(() => (view === 'settings' ? setView('main') : onBack()), [view, onBack]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [back, busy]);

  const leave = async () => {
    setBusy(true);
    await signOut();
    setBusy(false);
  };

  const switchTo = (next: Method) => {
    setMethod(next);
    setCodeSent(false);
    setGoogleError(null);
  };

  /** A code on its way (or a forgotten password's request sent): the other ways in hide, and Google's last problem is old news. */
  const onCodeSent = useCallback((sent: boolean) => {
    setCodeSent(sent);
    if (sent) setGoogleError(null);
  }, []);

  const signInGoogle = async (code: string) => {
    setBusy(true);
    try {
      await signInWithGoogle({ code });
      sound.play('upgrade');
    } catch (err) {
      const next = googleSignup(err);
      if (next) {
        setSignup(next);
      } else {
        sound.play('denied');
        setGoogleError(errorText(err));
      }
    } finally {
      setBusy(false);
    }
  };

  /** Opens Google's window straight from the click (an await first and browsers block it), then signs in with its code. */
  const continueWithGoogle = () => {
    if (!google.clientId || busy) return;
    if (google.script === 'failed') {
      sound.play('denied');
      setGoogleError(t("Couldn't load Google sign-in. Check your connection and try again."));
      google.load();
      return;
    }
    setGoogleError(null);
    requestGoogleCode(google.clientId).then(
      (code) => void signInGoogle(code),
      (err: unknown) => {
        // Closing Google's window or saying no there needs no message.
        if (err instanceof GoogleCodeError && err.problem === 'cancelled') return;
        sound.play('denied');
        setGoogleError(errorText(err));
      },
    );
  };

  /** Back to the start from a new Google account's username, with what went wrong if anything did. */
  const leaveSignup = (error?: string) => {
    setSignup(null);
    setGoogleError(error ?? null);
  };

  return (
    <div className="overlay overlay-dim">
      <div className="card card-account">
        {/* Signed in, the way out is "Go to game" below instead. */}
        {!(account && view === 'main') && (
          <div className="card-head">
            <button className="btn btn-ghost btn-back" onClick={back} disabled={busy}>
              <ChevronIcon dir="left" /> {t('Back')}
            </button>
            <PrivacyLink />
          </div>
        )}

        {account && view === 'settings' ? (
          <AccountSettingsView username={account.user.username} settings={settings} onChange={setSettings} />
        ) : account ? (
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
            <p className="sub">{t('Your cars, upgrades, coins and levels go with your account, on any device. The same account works in Tarkib.')}</p>
            {settings?.passwordReset && (
              <p className="reset-note" role="status">
                {t('An admin set this password for you. Pick a new one that only you know.')}
              </p>
            )}
            <button className="btn btn-primary" onClick={onBack} disabled={busy}>
              <PlayIcon /> {t('Go to game')}
            </button>
            <div className="account-more">
              <button className="btn" onClick={onLeaderboard} disabled={busy}>
                <TrophyIcon /> {t('Leaderboard')}
              </button>
              <button className="btn" onClick={() => setView('settings')} disabled={busy}>
                <GearIcon /> {t('Account settings')}
              </button>
            </div>
            <button className="btn btn-ghost" onClick={() => void leave()} disabled={busy}>
              {t('Sign out')}
            </button>
            <p className="hint">{t('Signing out keeps your progress in your account. This device then starts a new guest game.')}</p>
          </>
        ) : (
          <div className="account-form">
            <h2>{t('Sign in or sign up')}</h2>
            <p className="sub">{t('Save your cars and coins, play on any device, make levels and race other players on the leaderboards.')}</p>
            {signup ? (
              <GoogleUsernameForm key={signup.ticket} signup={signup} busy={busy} setBusy={setBusy} onLeave={leaveSignup} />
            ) : method === 'signin' ? (
              <PasswordForm key="signin" busy={busy} setBusy={setBusy} />
            ) : method === 'signup' ? (
              <SignUpForm key="signup" busy={busy} setBusy={setBusy} />
            ) : method === 'forgot' ? (
              <ForgotForm key="forgot" busy={busy} setBusy={setBusy} onSent={onCodeSent} onDone={() => switchTo('signin')} />
            ) : (
              <CodeForm key="sms" busy={busy} setBusy={setBusy} onCodeSent={onCodeSent} />
            )}
            {!codeSent && !signup && method !== 'forgot' && google.clientId && (
              <>
                <p className="account-or">{t('or')}</p>
                <button type="button" className="btn btn-google" disabled={busy || google.script === 'loading'} onClick={continueWithGoogle}>
                  <GoogleLogo />
                  {t('Continue with Google')}
                </button>
                {googleError && (
                  <p className="form-error" role="alert">
                    {googleError}
                  </p>
                )}
              </>
            )}
            {!codeSent && !signup && (
              <div className="account-alt">
                {method === 'signin' ? (
                  <>
                    <button type="button" className="link-btn" disabled={busy} onClick={() => switchTo('signup')}>
                      {t('New here? Create an account')}
                    </button>
                    <button type="button" className="link-btn" disabled={busy} onClick={() => switchTo('forgot')}>
                      {t('Forgot your password?')}
                    </button>
                  </>
                ) : (
                  <button type="button" className="link-btn" disabled={busy} onClick={() => switchTo('signin')}>
                    {method === 'signup' ? t('Have an account? Sign in') : method === 'forgot' ? t('Back to sign in') : t('Sign in with your username')}
                  </button>
                )}
                {method !== 'sms' && method !== 'forgot' && google.sms && (
                  <button type="button" className="link-btn" disabled={busy} onClick={() => switchTo('sms')}>
                    {t('Sign in with your mobile number')}
                  </button>
                )}
              </div>
            )}
            {hasGuestProgress && method !== 'forgot' && <p className="hint">{t('The coins, cars and levels you have now are added to your account.')}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

/** Signing in or up with a one-time code texted to a mobile number. */
function CodeForm({ busy, setBusy, onCodeSent }: { busy: boolean; setBusy: (b: boolean) => void; onCodeSent: (sent: boolean) => void }) {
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
    if (to.replace(/\D/g, '').length < 10 && to.replace(/[^۰-۹٠-٩]/g, '').length < 10) return setError(t('Enter your mobile number, like 0912 345 6789.'));
    setBusy(true);
    setError(null);
    try {
      const sent = await api.sendCode('sms', to);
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
        channel: 'sms',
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
          <span>{t('Mobile number')}</span>
          <input
            ref={input}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={digits('0912 345 6789')}
            maxLength={24}
            dir="ltr"
            disabled={busy}
          />
        </label>
      )}
      {step !== 'address' && (
        <>
          <p className="code-sent">
            {tx('We texted a code to {to}', { to: <strong dir="ltr">{digits(sentTo)}</strong> })}{' '}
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
      {step === 'username' && <PrivacyConsent />}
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

/** A Google account new here: the player picks a username, and the account is made. */
function GoogleUsernameForm({ signup, busy, setBusy, onLeave }: { signup: GoogleSignup; busy: boolean; setBusy: (b: boolean) => void; onLeave: (error?: string) => void }) {
  const [username, setUsername] = useState('');
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const name = username.trim();
    if (!USERNAME_RE.test(name)) return setError(t('Usernames are 3 to 20 English letters, digits or underscores.'));
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle({ ticket: signup.ticket, username: name });
      sound.play('upgrade');
    } catch (err) {
      sound.play('denied');
      // An old ticket means signing in with Google again; anything else (a taken name) can be fixed here.
      if (err instanceof ApiFailure && err.code === 'google_expired') onLeave(err.message);
      else setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="code-form">
      <p className="code-sent">
        {tx('New account with Google: {email}', { email: <strong dir="ltr">{signup.email}</strong> })}{' '}
        <button type="button" className="link-btn" disabled={busy} onClick={() => onLeave()}>
          {t('Change')}
        </button>
      </p>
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
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <PrivacyConsent />
      <button className="btn btn-primary" type="submit" disabled={busy}>
        {busy ? t('One moment…') : t('Create account')}
      </button>
      <p className="hint">{t('Your username is shown on the leaderboards. Only English letters, digits and _ are allowed.')}</p>
    </form>
  );
}

/** Google's four-colour "G", which its branding puts on the button unchanged. */
function GoogleLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** Signing in with a username and a password (an account made with an email address may use that). */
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
    const login = username.trim();
    if (!login || !password) return setError(t('Enter your username and password.'));
    setBusy(true);
    setError(null);
    try {
      // A password an admin set: the account screen then opens its settings to pick a new one.
      await signIn(login, password);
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
          maxLength={190}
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

/** A box for a mobile number: Latin digits in a left-to-right box, Persian ones fine too (the server reads both). */
function PhoneInput({ value, onChange, disabled, autoFocus }: { value: string; onChange: (v: string) => void; disabled: boolean; autoFocus?: boolean }) {
  return (
    <input
      autoFocus={autoFocus}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      spellCheck={false}
      placeholder={digits('0912 345 6789')}
      maxLength={24}
      dir="ltr"
      disabled={disabled}
    />
  );
}

/**
 * A new account with a username and a password, and a mobile number if the player wants: its box shows only after
 * "Add a mobile number", so nobody takes it for a box they have to fill in.
 */
function SignUpForm({ busy, setBusy }: { busy: boolean; setBusy: (b: boolean) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [withPhone, setWithPhone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);

  useEffect(() => {
    first.current?.focus();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const name = username.trim();
    const number = phone.trim();
    if (!USERNAME_RE.test(name)) return setError(t('Usernames are 3 to 20 English letters, digits or underscores.'));
    if (password.length < PASSWORD_MIN) return setError(t('Passwords need at least {n} characters.', { n: PASSWORD_MIN }));
    if (number && !looksLikePhone(number)) return setError(t('Enter your mobile number, like 0912 345 6789.'));
    setBusy(true);
    setError(null);
    try {
      await signUp({ username: name, password, ...(number ? { phone: number } : {}) });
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
        <small className="field-hint">{t('Your username is shown on the leaderboards. Only English letters, digits and _ are allowed.')}</small>
      </label>
      <label className="field">
        <span>{t('Password')}</span>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" maxLength={200} dir="ltr" disabled={busy} />
        <small className="field-hint">{t('At least {n} characters.', { n: PASSWORD_MIN })}</small>
      </label>
      {withPhone ? (
        <label className="field">
          <span>{t('Mobile number (optional)')}</span>
          <PhoneInput value={phone} onChange={setPhone} disabled={busy} autoFocus />
          <small className="field-hint">{t("If you forget your password, we'll send a new one to this number.")}</small>
        </label>
      ) : (
        <button type="button" className="link-btn" onClick={() => setWithPhone(true)} disabled={busy}>
          {t('Add a mobile number (optional)')}
        </button>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <PrivacyConsent />
      <button className="btn btn-primary" type="submit" disabled={busy}>
        {busy ? t('One moment…') : t('Create account')}
      </button>
    </form>
  );
}

/** A forgotten password: the username and a number to send a new one to. The admins answer it (by hand until texts work). */
function ForgotForm({ busy, setBusy, onSent, onDone }: { busy: boolean; setBusy: (b: boolean) => void; onSent: (sent: boolean) => void; onDone: () => void }) {
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  /** The number the request went with, once it's sent. */
  const [sentTo, setSentTo] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);

  useEffect(() => {
    first.current?.focus();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const name = username.trim();
    const number = phone.trim();
    if (!name) return setError(t('Enter your username.'));
    if (!looksLikePhone(number)) return setError(t('Enter your mobile number, like 0912 345 6789.'));
    setBusy(true);
    setError(null);
    try {
      await api.forgotPassword({ username: name, phone: number });
      sound.play('upgrade');
      setSentTo(number);
      onSent(true);
    } catch (err) {
      sound.play('denied');
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  if (sentTo !== null) {
    return (
      <div className="code-form">
        <p className="form-ok" role="status">
          {tx("Request sent. We'll send a new password to {phone} soon. Sign in with it, then pick your own in your account.", {
            phone: <strong dir="ltr">{digits(sentTo)}</strong>,
          })}
        </p>
        <button type="button" className="btn btn-primary" onClick={onDone}>
          {t('Back to sign in')}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="code-form">
      <p className="hint">{t("Forgot your password? Give us your username and a mobile number: we'll send a new password there.")}</p>
      <label className="field">
        <span>{t('Username')}</span>
        <input
          ref={first}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={40}
          dir="ltr"
          disabled={busy}
        />
      </label>
      <label className="field">
        <span>{t('Mobile number')}</span>
        <PhoneInput value={phone} onChange={setPhone} disabled={busy} />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn-primary" type="submit" disabled={busy}>
        {busy ? t('One moment…') : t('Send request')}
      </button>
    </form>
  );
}

/**
 * The signed-in player's settings: their mobile number, then a new password; the password first when an admin set it
 * (the order stays put once they change it, so nothing jumps).
 */
function AccountSettingsView({ username, settings, onChange }: { username: string; settings: AccountSettings | null; onChange: (s: AccountSettings) => void }) {
  const [failed, setFailed] = useState(false);
  const passwordFirst = useRef<boolean | null>(null);
  if (settings && passwordFirst.current === null) passwordFirst.current = settings.passwordReset;
  // Still loading (or failed): fetch it here, so this view also works on its own.
  useEffect(() => {
    if (settings) return;
    let open = true;
    api.account().then(
      (s) => open && onChange(s),
      (e: unknown) => open && !lostSignIn(e) && setFailed(true),
    );
    return () => {
      open = false;
    };
  }, [settings, onChange]);

  return (
    <div className="account-form account-settings">
      <h2>{t('Account settings')}</h2>
      {!settings ? (
        failed ? (
          <p className="form-error" role="alert">
            {t("Can't reach the server. Check your connection.")}
          </p>
        ) : (
          <p className="sub">{t('One moment…')}</p>
        )
      ) : (
        <>
          {settings.passwordReset && (
            <p className="reset-note" role="status">
              {t('An admin set this password for you. Pick a new one that only you know.')}
            </p>
          )}
          {passwordFirst.current && <PasswordSettings username={username} settings={settings} onChange={onChange} />}
          <PhoneSettings settings={settings} onChange={onChange} />
          {!passwordFirst.current && <PasswordSettings username={username} settings={settings} onChange={onChange} />}
        </>
      )}
    </div>
  );
}

/** The mobile number on the account: added, changed or removed. */
function PhoneSettings({ settings, onChange }: { settings: AccountSettings; onChange: (s: AccountSettings) => void }) {
  const [phone, setPhone] = useState(settings.phone ? localPhone(settings.phone) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const save = async (next: string | null) => {
    if (busy) return;
    setDone(null);
    // An empty box removes a saved number; with none saved there's nothing to save.
    if (next === null ? !settings.phone : !looksLikePhone(next)) return setError(t('Enter your mobile number, like 0912 345 6789.'));
    setBusy(true);
    setError(null);
    try {
      const s = await api.setPhone(next);
      onChange(s);
      setPhone(s.phone ? localPhone(s.phone) : '');
      setDone(s.phone ? t('Number saved') : t('Number removed'));
    } catch (err) {
      if (lostSignIn(err)) return;
      sound.play('denied');
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="code-form settings-section"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save(phone.trim() || null);
      }}
    >
      <h3>{t('Mobile number')}</h3>
      <label className="field">
        <PhoneInput value={phone} onChange={(v) => (setPhone(v), setDone(null))} disabled={busy} />
        <small className="field-hint">{t('For getting back into your account if you forget your password. Only admins see it.')}</small>
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {done && (
        <p className="form-ok" role="status">
          {done}
        </p>
      )}
      <button className="btn" type="submit" disabled={busy}>
        {busy ? t('One moment…') : t('Save number')}
      </button>
      {settings.phone && (
        <button type="button" className="link-btn" disabled={busy} onClick={() => void save(null)}>
          {t('Remove number')}
        </button>
      )}
    </form>
  );
}

/** A new password: with the current one, unless the account has none yet (made with a texted code or Google). */
function PasswordSettings({ username, settings, onChange }: { username: string; settings: AccountSettings; onChange: (s: AccountSettings) => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setDone(false);
    if (settings.hasPassword && !current) return setError(t('Enter your current password.'));
    if (next.length < PASSWORD_MIN) return setError(t('Passwords need at least {n} characters.', { n: PASSWORD_MIN }));
    setBusy(true);
    setError(null);
    try {
      onChange(await api.changePassword({ ...(settings.hasPassword ? { currentPassword: current } : {}), newPassword: next }));
      sound.play('upgrade');
      setCurrent('');
      setNext('');
      setDone(true);
    } catch (err) {
      if (lostSignIn(err)) return;
      sound.play('denied');
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="code-form settings-section" noValidate onSubmit={(e) => void submit(e)}>
      <h3>{settings.hasPassword ? t('Change password') : t('Set a password')}</h3>
      {/* For password managers: which account the new password is for. */}
      <input className="visually-hidden" type="text" autoComplete="username" value={username} readOnly tabIndex={-1} aria-hidden="true" />
      {settings.hasPassword && (
        <label className="field">
          <span>{t('Current password')}</span>
          <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" maxLength={200} dir="ltr" disabled={busy} />
        </label>
      )}
      <label className="field">
        <span>{t('New password')}</span>
        <input type="password" value={next} onChange={(e) => (setNext(e.target.value), setDone(false))} autoComplete="new-password" maxLength={200} dir="ltr" disabled={busy} />
        <small className="field-hint">{t('At least {n} characters.', { n: PASSWORD_MIN })}</small>
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {done && (
        <p className="form-ok" role="status">
          {t('Password changed. Your other devices are signed out.')}
        </p>
      )}
      <button className={`btn${settings.passwordReset ? ' btn-primary' : ''}`} type="submit" disabled={busy}>
        {busy ? t('One moment…') : t('Save password')}
      </button>
    </form>
  );
}
