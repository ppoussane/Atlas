import { useCallback, useEffect, useRef, useState } from 'react';
import { bus, type RunResult } from './bus';
import { sound } from './game/audio/sound';
import { setTestDrive, setTrialDrive, type LevelDef } from './game/levels';
import { forgetOpenedLink, installed, readOpenedLink, type OpenedLink } from './links';
import { PhaserView } from './game/PhaserView';
import { onProgressReload } from './net/sync';
import { loadSave, writeSave } from './storage';
import { AccountScreen } from './ui/Account';
import { CoinStore } from './ui/Coins';
import { CreatorProfile } from './ui/Creator';
import { Garage } from './ui/Garage';
import { Hud } from './ui/Hud';
import { Leaderboard } from './ui/Leaderboard';
import { Levels } from './ui/Levels';
import { KeyHint, Pedals } from './ui/Pedals';
import { GameOver, PauseMenu, RotateHint, TitleScreen } from './ui/Screens';
import { Landing, SharedLevel } from './ui/SharedLink';

type Screen = 'title' | 'playing' | 'paused' | 'over' | 'garage' | 'levels' | 'account' | 'leaderboard' | 'coins' | 'landing' | 'link' | 'creator';

/** Menus shown over the game's start line (the scene waits behind them, ready to go). */
const AT_START: readonly Screen[] = ['title', 'account', 'leaderboard', 'landing', 'link'];

/**
 * The level link the game was opened with (links.ts). In a browser it first shows the ways to get the app or to
 * play here; the installed game goes straight to the level.
 */
const OPENED = readOpenedLink();

export function App() {
  const [screen, setScreen] = useState<Screen>(OPENED ? (installed ? 'link' : 'landing') : 'title');
  const [link] = useState<OpenedLink | null>(OPENED);
  const [result, setResult] = useState<RunResult | null>(null);
  const [save, setSave] = useState(loadSave);
  const [muted, setMuted] = useState(save.muted);
  // Where the account and leaderboard screens go back to.
  const [accountBack, setAccountBack] = useState<Screen>('title');
  const [boardBack, setBoardBack] = useState<Screen>('title');
  const [coinsBack, setCoinsBack] = useState<Screen>('title');
  const [creatorBack, setCreatorBack] = useState<Screen>('title');
  const [creatorId, setCreatorId] = useState(0);
  // The levels screen opens on the level editor (coming back from a test drive).
  const [levelsEditor, setLevelsEditor] = useState(false);
  // Remounts the menus when progress changes from outside (sign in or out, another device).
  const [progressKey, setProgressKey] = useState(0);
  const screenRef = useRef(screen);
  screenRef.current = screen;

  useEffect(() => sound.setMuted(muted), [muted]);

  // Reloading starts the game as usual once a link has been read.
  useEffect(() => {
    if (OPENED) forgetOpenedLink();
  }, []);

  useEffect(
    () =>
      bus.on('game:over', (r) => {
        // The free run from a link is over: driving the level again takes unlocking it.
        if (r.trial) setTrialDrive(null);
        setResult(r);
        setSave(loadSave());
        setScreen('over');
      }),
    [],
  );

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
    sound.resume();
    bus.emit('ui:title'); // restarts the scene, so it shows the car picked in the garage
    setResult(null);
    setSave(loadSave());
    setScreen('title');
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

  const openLeaderboard = useCallback((from: Screen) => {
    sound.unlock();
    setBoardBack(from);
    setScreen('leaderboard');
  }, []);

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

  return (
    <div className="app">
      <PhaserView />
      {(screen === 'playing' || screen === 'paused') && <Hud onPause={pause} showPause={screen === 'playing'} />}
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
          onAccount={() => openAccount('title')}
          onCoins={() => openCoins('title')}
          onMute={toggleMute}
        />
      )}
      {screen === 'paused' && (
        <PauseMenu muted={muted} onResume={resume} onRestart={restart} onTitle={toTitle} onMute={toggleMute} />
      )}
      {screen === 'over' && result && (
        <GameOver result={result} onRetry={restart} onGarage={openGarage} onTitle={toTitle} onAccount={() => openAccount('over')} onEditor={backToEditor} onLevel={backToLink} />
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
        />
      )}
      {screen === 'coins' && <CoinStore onBack={() => back(coinsBack)} onAccount={() => openAccount('coins')} />}
      {screen === 'account' && <AccountScreen onBack={() => back(accountBack)} onLeaderboard={() => openLeaderboard('account')} />}
      {screen === 'leaderboard' && <Leaderboard onBack={() => back(boardBack)} onAccount={() => openAccount('leaderboard')} />}
      {/* The landing is read before deciding to play, so it shows on an upright phone too. */}
      {screen !== 'landing' && <RotateHint />}
    </div>
  );
}
