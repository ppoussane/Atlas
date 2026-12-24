import { useCallback, useEffect, useRef, useState } from 'react';
import { bus, type ContinueOffer, type RunResult } from './bus';
import { sound } from './game/audio/sound';
import { challengeDriveLevel, getLevel, setChallengeDrive, setTestDrive, setTrialDrive, testDriveLevel, trialDriveLevel, type LevelDef } from './game/levels';
import { t } from './i18n';
import { forgetOpenedLink, installed, readOpenedLink, type OpenedLink } from './links';
import { PhaserView } from './game/PhaserView';
import { drivable, levelDef, rememberLevel } from './net/levels';
import { loadNotifications, startNotifications } from './net/notifications';
import { onPushNews, openedFromAlert, startPush } from './net/push';
import { currentAccount } from './net/session';
import { onProgressReload } from './net/sync';
import type { RaceChallenge, RaceNotification } from './net/types';
import { closeOpening } from './opening/opening';
import { selectLevel } from './progress';
import { loadSave, writeSave } from './storage';
import { AccountScreen } from './ui/Account';
import { Challenges, type ChallengeDraft } from './ui/Challenges';
import { CoinStore } from './ui/Coins';
import { CreatorProfile } from './ui/Creator';
import { Garage } from './ui/Garage';
import { Hud } from './ui/Hud';
import { Leaderboard } from './ui/Leaderboard';
import { Levels } from './ui/Levels';
import { NotificationsScreen, NotificationToasts } from './ui/Notifications';
import { KeyHint, Pedals } from './ui/Pedals';
import { refusedText } from './ui/refused';
import { ReportScreen } from './ui/Report';
import { ContinueCard, GameOver, PauseMenu, RotateHint, TitleScreen } from './ui/Screens';
import { Landing, SharedLevel } from './ui/SharedLink';

type Screen =
  | 'title'
  | 'playing'
  | 'paused'
  | 'continue'
  | 'over'
  | 'garage'
  | 'levels'
  | 'account'
  | 'leaderboard'
  | 'coins'
  | 'landing'
  | 'link'
  | 'creator'
  | 'challenges'
  | 'notifications'
  | 'report';

/** Menus shown over the game's start line (the scene waits behind them, ready to go). */
const AT_START: readonly Screen[] = ['title', 'account', 'leaderboard', 'landing', 'link', 'challenges', 'notifications'];

/**
 * Where new notifications pop up: menus the player can leave without losing anything. Elsewhere (driving, a form
 * being filled in) they wait.
 */
const NOTES_POP_UP: readonly Screen[] = ['title', 'over', 'garage', 'leaderboard', 'creator'];

/**
 * The level link the game was opened with (links.ts). In a browser it first shows the ways to get the app or to
 * play here; the installed game goes straight to the level.
 */
const OPENED = readOpenedLink();

/** The game was opened by tapping an alert (public/sw.js): it starts on the notifications list. */
const FROM_ALERT = !OPENED && openedFromAlert();

export function App() {
  const [screen, setScreen] = useState<Screen>(OPENED ? (installed ? 'link' : 'landing') : FROM_ALERT && currentAccount() ? 'notifications' : 'title');
  const [link] = useState<OpenedLink | null>(OPENED);
  const [result, setResult] = useState<RunResult | null>(null);
  // A run that ended and can go on for coins.
  const [offer, setOffer] = useState<ContinueOffer | null>(null);
  const [save, setSave] = useState(loadSave);
  const [muted, setMuted] = useState(save.muted);
  // Where the account and leaderboard screens go back to.
  const [accountBack, setAccountBack] = useState<Screen>('title');
  const [boardBack, setBoardBack] = useState<Screen>('title');
  // The level the leaderboard opens on (null: the one being played).
  const [boardLevel, setBoardLevel] = useState<string | null>(null);
  const [notesBack, setNotesBack] = useState<Screen>('title');
  // Reporting a bug: from the title, or a paused run, which waits.
  const [reportBack, setReportBack] = useState<'title' | 'paused'>('title');
  const [coinsBack, setCoinsBack] = useState<Screen>('title');
  const [creatorBack, setCreatorBack] = useState<Screen>('title');
  const [creatorId, setCreatorId] = useState(0);
  const [challengesBack, setChallengesBack] = useState<Screen>('title');
  // The form for a new challenge, filled in, when the challenges screen opens on it.
  const [challengeDraft, setChallengeDraft] = useState<ChallengeDraft | null>(null);
  // The levels screen opens on the level editor (coming back from a test drive).
  const [levelsEditor, setLevelsEditor] = useState(false);
  // Remounts the menus when progress changes from outside (sign in or out, another device).
  const [progressKey, setProgressKey] = useState(0);
  const screenRef = useRef(screen);
  screenRef.current = screen;
  // A short message over the menus (coins kept by Save and quit), or a longer one that stays twice as long.
  const [notice, setNotice] = useState<{ id: number; text: string; long?: boolean } | null>(null);
  // The run Save and quit just ended, if it had started (game:over, reason quit).
  const quitRun = useRef<RunResult | null>(null);

  useEffect(() => sound.setMuted(muted), [muted]);

  // Notifications come in while the game is open (net/notifications.ts), and as alerts while it's closed (net/push.ts).
  useEffect(() => startNotifications(), []);
  useEffect(() => startPush(), []);

  // The opening gives way to the first screen (opened from a link or an alert, without waiting to be read).
  useEffect(() => closeOpening(!OPENED && !FROM_ALERT), []);

  // Reloading starts the game as usual once a link has been read.
  useEffect(() => {
    if (OPENED) forgetOpenedLink();
  }, []);

  useEffect(
    () =>
      bus.on('game:over', (r) => {
        // Save and quit takes it from here (saveAndQuit), without the game over card.
        if (r.reason === 'quit') {
          quitRun.current = r;
          return;
        }
        // The free run from a link is over: driving the level again takes unlocking it.
        if (r.trial) setTrialDrive(null);
        // A challenge won: driving again is an ordinary run on the saved level.
        if (r.challenge && r.distance > r.challenge.target) setChallengeDrive(null);
        setOffer(null);
        setResult(r);
        setSave(loadSave());
        setScreen('over');
      }),
    [],
  );

  useEffect(
    () =>
      bus.on('game:offer', (o) => {
        setOffer(o);
        setScreen('continue');
      }),
    [],
  );

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), notice.long ? 6400 : 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Bought on this device, but taken back by the server.
  useEffect(() => bus.on('net:refused', (items) => setNotice({ id: Date.now(), text: refusedText(items), long: true })), []);

  useEffect(
    () =>
      onProgressReload(() => {
        setSave(loadSave());
        setProgressKey((k) => k + 1);
        // The car and level behind the menu may have changed: set the start line up again.
        if (AT_START.includes(screenRef.current)) bus.emit('ui:title');
      }),
    [],
  );

  const start = useCallback(() => {
    sound.unlock();
    bus.emit('ui:start');
    setScreen('playing');
  }, []);

  const pause = useCallback(() => {
    bus.emit('ui:pause');
    sound.pause();
    setScreen('paused');
  }, []);

  const resume = useCallback(() => {
    sound.resume();
    bus.emit('ui:resume');
    setScreen('playing');
  }, []);

  /** Pays to carry on the run that ended. (With the coins gone meanwhile, the scene ends it after all: game:over.) */
  const carryOn = useCallback(() => {
    sound.unlock();
    sound.resume();
    setOffer(null);
    setScreen('playing');
    bus.emit('ui:continue');
  }, []);

  /** The run is over after all: game:over comes back at once, with its card. */
  const giveUp = useCallback(() => bus.emit('ui:giveup'), []);

  const restart = useCallback(() => {
    sound.unlock();
    sound.resume();
    bus.emit('ui:restart');
    setResult(null);
    setScreen('playing');
  }, []);

  const toTitle = useCallback(() => {
    setTestDrive(null);
    setTrialDrive(null);
    setChallengeDrive(null);
    sound.resume();
    bus.emit('ui:title'); // restarts the scene, so it shows the car picked in the garage
    setResult(null);
    setSave(loadSave());
    setScreen('title');
  }, []);

  /**
   * Save and quit (pause menu): the scene ends the run where it is, keeping its coins and distance, and goes back to
   * its start line. Then the menu the run came from: the shared level after its free run, the challenges after a
   * challenge's run, otherwise the title.
   */
  const saveAndQuit = useCallback(() => {
    quitRun.current = null;
    const fromLink = trialDriveLevel() !== null;
    const fromChallenge = challengeDriveLevel() !== null;
    sound.resume();
    bus.emit('ui:savequit'); // game:over (reason quit) comes back at once when the run had started
    const run = quitRun.current as RunResult | null; // (set by the game:over listener during the emit)
    quitRun.current = null;
    setTrialDrive(null);
    setChallengeDrive(null);
    setResult(null);
    setSave(loadSave());
    if (fromChallenge) {
      setChallengeDraft(null);
      setChallengesBack('title');
    }
    setScreen(fromLink ? 'link' : fromChallenge ? 'challenges' : 'title');
    const kept = run ? run.coins + run.bonus : 0;
    if (kept > 0) setNotice({ id: Date.now(), text: t('Saved: +{n} coins', { n: kept }) });
  }, []);

  const openGarage = useCallback(() => {
    sound.unlock();
    setScreen('garage');
  }, []);

  const openLevels = useCallback((editor = false) => {
    sound.unlock();
    setLevelsEditor(editor);
    setScreen('levels');
  }, []);

  /** Drives the level being made in the editor: the game plays it instead of the saved level, and keeps nothing. */
  const testDrive = useCallback((def: LevelDef) => {
    setTestDrive(def);
    sound.unlock();
    sound.resume();
    bus.emit('ui:restart');
    setResult(null);
    setScreen('playing');
  }, []);

  /** The one free run on a level from a shared link (links.ts): played instead of the saved level. */
  const trialDrive = useCallback((def: LevelDef) => {
    setTrialDrive(def);
    sound.unlock();
    sound.resume();
    bus.emit('ui:restart');
    setResult(null);
    setScreen('playing');
  }, []);

  /** Back to the level from the link (after its free run): the start line behind it shows the saved level again. */
  const backToLink = useCallback(() => {
    setTrialDrive(null);
    sound.resume();
    bus.emit('ui:title');
    setResult(null);
    setSave(loadSave());
    setScreen('link');
  }, []);

  /** The challenges screen; with `draft`, on the form for a new one. A challenge's run is over: the saved level is back. */
  const openChallenges = useCallback((from: Screen, draft: ChallengeDraft | null = null) => {
    sound.unlock();
    if (from === 'over' || challengeDriveLevel()) {
      setChallengeDrive(null);
      sound.resume();
      bus.emit('ui:title');
      setResult(null);
    }
    setChallengeDraft(draft);
    setChallengesBack(from === 'over' ? 'title' : from);
    setScreen('challenges');
  }, []);

  /** Drives a challenge the player is taking on: its level instead of the saved one, with the distance to beat on the road. */
  const driveChallenge = useCallback((c: RaceChallenge) => {
    const def = c.level ? levelDef(c.level) : getLevel(c.levelId);
    setChallengeDrive({ def, challengeId: c.id, rival: c.challenger.username, target: c.target, endsAt: Date.parse(c.endsAt) });
    sound.unlock();
    sound.resume();
    bus.emit('ui:restart');
    setResult(null);
    setScreen('playing');
  }, []);

  const openCreator = useCallback((id: number, from: Screen) => {
    sound.unlock();
    setCreatorId(id);
    setCreatorBack(from);
    setScreen('creator');
  }, []);

  const backToEditor = useCallback(() => {
    setTestDrive(null);
    sound.resume();
    bus.emit('ui:title');
    setResult(null);
    setSave(loadSave());
    openLevels(true);
  }, [openLevels]);

  const openCoins = useCallback((from: Screen) => {
    sound.unlock();
    setCoinsBack(from);
    setScreen('coins');
  }, []);

  const openAccount = useCallback((from: Screen) => {
    sound.unlock();
    setAccountBack(from);
    setScreen('account');
  }, []);

  const openLeaderboard = useCallback((from: Screen, levelId: string | null = null) => {
    sound.unlock();
    setBoardBack(from);
    setBoardLevel(levelId);
    setScreen('leaderboard');
  }, []);

  const openNotifications = useCallback((from: Screen) => {
    sound.unlock();
    setNotesBack(from === 'notifications' ? 'title' : from);
    setScreen('notifications');
  }, []);

  const openReport = useCallback((from: 'title' | 'paused') => {
    // (A paused run's sound stays off.)
    if (from === 'title') sound.unlock();
    setReportBack(from);
    setScreen('report');
  }, []);

  /** A notification that popped up, tapped: the challenges for news of one, otherwise the list. */
  const openNote = useCallback(
    (n: RaceNotification | null) => {
      if (n?.kind.startsWith('challenge_')) openChallenges(screenRef.current);
      else openNotifications(screenRef.current);
    },
    [openChallenges, openNotifications],
  );

  // An alert came in while the game is in view: it pops up here instead. One tapped while the game was open opens the
  // list, unless that would end a run or lose what's being typed (then it pops up when the player gets to a menu).
  useEffect(
    () =>
      onPushNews((news) => {
        if (news === 'open' && (NOTES_POP_UP.includes(screenRef.current) || screenRef.current === 'challenges')) openNotifications(screenRef.current);
        else void loadNotifications().catch(() => undefined);
      }),
    [openNotifications],
  );

  /** Drives the level a notification is about (a record was broken there): it becomes the level being played. */
  const driveNote = useCallback(
    (n: RaceNotification) => {
      if (!n.levelId) return;
      if (n.level && drivable(n.level)) rememberLevel(n.level);
      if (!selectLevel(n.levelId)) return sound.play('denied');
      restart();
    },
    [restart],
  );

  const back = useCallback(
    (to: Screen) => {
      if (to === 'title') return toTitle();
      setSave(loadSave());
      setScreen(to);
    },
    [toTitle],
  );

  const toggleMute = useCallback(() => {
    setMuted((m) => {
      writeSave({ muted: !m });
      return !m;
    });
  }, []);

  // Keyboard shortcuts for the menus. Driving keys are read by the game itself.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (screen === 'playing') pause();
        else if (screen === 'paused') resume();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, pause, resume]);

  // Pause automatically when the tab or app goes to the background.
  useEffect(() => {
    const onHide = () => {
      if (document.hidden && screen === 'playing') pause();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [screen, pause]);

  /** A bug is being reported from a paused run: it stays as it is behind the form. */
  const reportInRun = screen === 'report' && reportBack === 'paused';

  return (
    <div className="app">
      <PhaserView />
      {(screen === 'playing' || screen === 'paused' || reportInRun) && <Hud onPause={pause} showPause={screen === 'playing'} />}
      {screen === 'playing' && (
        <>
          <Pedals />
          <KeyHint />
        </>
      )}
      {screen === 'title' && (
        <TitleScreen
          key={progressKey}
          save={save}
          muted={muted}
          onStart={start}
          onGarage={openGarage}
          onLevels={() => openLevels()}
          onLeaderboard={() => openLeaderboard('title')}
          onChallenges={() => openChallenges('title')}
          onNotifications={() => openNotifications('title')}
          onAccount={() => openAccount('title')}
          onCoins={() => openCoins('title')}
          onMute={toggleMute}
          onReport={() => openReport('title')}
        />
      )}
      {screen === 'paused' && (
        <PauseMenu
          muted={muted}
          canSave={testDriveLevel() === null}
          onResume={resume}
          onRestart={restart}
          onSaveQuit={saveAndQuit}
          onTitle={toTitle}
          onMute={toggleMute}
          onReport={() => openReport('paused')}
        />
      )}
      {screen === 'continue' && offer && <ContinueCard offer={offer} onContinue={carryOn} onGiveUp={giveUp} />}
      {screen === 'over' && result && (
        <GameOver
          result={result}
          onRetry={restart}
          onGarage={openGarage}
          onTitle={toTitle}
          onAccount={() => openAccount('over')}
          onEditor={backToEditor}
          onLevel={backToLink}
          onChallenges={() => openChallenges('over')}
          onChallenge={() => openChallenges('over', { levelId: result.levelId })}
        />
      )}
      {screen === 'garage' && <Garage key={progressKey} onBack={toTitle} onDrive={restart} onCoins={() => openCoins('garage')} />}
      {screen === 'levels' && (
        <Levels
          key={progressKey}
          onBack={toTitle}
          onDrive={restart}
          onTestDrive={testDrive}
          onAccount={(fromEditor) => {
            setLevelsEditor(!!fromEditor);
            openAccount('levels');
          }}
          onCoins={() => openCoins('levels')}
          onCreator={(id) => openCreator(id, 'levels')}
          startInEditor={levelsEditor}
        />
      )}
      {screen === 'landing' && link && <Landing link={link} onPlay={() => setScreen('link')} />}
      {screen === 'link' && link && (
        <SharedLevel
          key={progressKey}
          link={link}
          onDrive={restart}
          onTrial={trialDrive}
          onAccount={() => openAccount('link')}
          onCoins={() => openCoins('link')}
          onCreator={(id) => openCreator(id, 'link')}
          onClose={toTitle}
        />
      )}
      {screen === 'creator' && (
        <CreatorProfile
          key={`${creatorId}:${progressKey}`}
          creatorId={creatorId}
          onBack={() => back(creatorBack)}
          onDrive={restart}
          onAccount={() => openAccount('creator')}
          onCoins={() => openCoins('creator')}
          onChallenge={(opponent) => openChallenges('creator', { opponent })}
        />
      )}
      {screen === 'challenges' && (
        <Challenges
          draft={challengeDraft}
          onBack={() => back(challengesBack)}
          onAccount={() => openAccount('challenges')}
          onCoins={() => openCoins('challenges')}
          onDrive={driveChallenge}
          onProfile={(id) => openCreator(id, 'challenges')}
        />
      )}
      {screen === 'coins' && <CoinStore onBack={() => back(coinsBack)} onAccount={() => openAccount('coins')} />}
      {screen === 'account' && <AccountScreen onBack={() => back(accountBack)} onLeaderboard={() => openLeaderboard('account')} />}
      {screen === 'leaderboard' && (
        <Leaderboard
          level={boardLevel}
          onBack={() => back(boardBack)}
          onAccount={() => openAccount('leaderboard')}
          onProfile={(id) => openCreator(id, 'leaderboard')}
          onChallenge={(opponent, levelId) => openChallenges('leaderboard', { opponent, levelId })}
        />
      )}
      {screen === 'notifications' && (
        <NotificationsScreen
          onBack={() => back(notesBack)}
          onAccount={() => openAccount('notifications')}
          onChallenges={() => openChallenges('notifications')}
          onDrive={driveNote}
          onLeaderboard={(levelId) => openLeaderboard('notifications', levelId)}
        />
      )}
      {screen === 'report' && <ReportScreen inRun={reportInRun} onBack={() => back(reportBack)} onAccount={() => openAccount('report')} />}
      <NotificationToasts hold={!NOTES_POP_UP.includes(screen)} onOpen={openNote} />
      {notice && (
        <div key={notice.id} className={notice.long ? 'menu-toast menu-toast-long' : 'menu-toast'} role="status">
          {notice.text}
        </div>
      )}
      {/* The landing is read before deciding to play, so it shows on an upright phone too. */}
      {screen !== 'landing' && <RotateHint />}
    </div>
  );
}
