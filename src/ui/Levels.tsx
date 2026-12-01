import { useEffect, useRef, useState } from 'react';
import { sound } from '../game/audio/sound';
import { LEVELS, getLevel, starsFor } from '../game/levels';
import { selectLevel, unlockLevel } from '../progress';
import { loadSave } from '../storage';
import { CheckIcon, ChevronIcon, CoinIcon, GiftIcon, LockIcon, MapIcon, PlayIcon, StarIcon } from './icons';
import { LevelPreview } from './LevelPreview';

const DIFFICULTY = ['', 'Easy', 'Medium', 'Hard'];

export function Levels({ onBack, onDrive }: { onBack: () => void; onDrive: () => void }) {
  const [save, setSave] = useState(loadSave);
  const [walletKey, setWalletKey] = useState(0);
  const grid = useRef<HTMLDivElement>(null);
  const current = getLevel(save.level);
  const freePick = save.freeLevel === null && LEVELS.some((l) => !save.levels.includes(l.id));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  // Start with the level being played in view.
  useEffect(() => {
    const box = grid.current;
    const card = box?.querySelector<HTMLElement>('.level-card.selected');
    if (box && card) {
      box.scrollLeft = card.offsetLeft - box.clientWidth / 2 + card.clientWidth / 2;
      box.scrollTop = card.offsetTop - box.clientHeight / 2 + card.clientHeight / 2;
    }
  }, []);

  const pick = (id: string) => {
    const next = selectLevel(id);
    if (next) setSave(next);
  };

  const unlock = (id: string, free: boolean) => {
    const next = unlockLevel(id, free);
    if (!next) {
      sound.play('denied');
      return;
    }
    setSave(next);
    if (!free) setWalletKey((k) => k + 1);
    sound.play('buy');
  };

  return (
    <div className="overlay overlay-garage">
      <div className="garage levels">
        <header className="garage-head">
          <button className="btn btn-ghost btn-back" onClick={onBack} aria-label="Back">
            <ChevronIcon dir="left" /> <span className="back-label">Back</span>
          </button>
          {freePick ? (
            <p className="free-banner">
              <GiftIcon size={20} /> Pick one level to unlock for free
            </p>
          ) : (
            <h2>
              <MapIcon /> Levels
            </h2>
          )}
          <div key={walletKey} className="wallet">
            <CoinIcon /> {save.bank.toLocaleString()}
          </div>
        </header>

        <div className="level-grid" ref={grid}>
          {LEVELS.map((level) => {
            const unlocked = save.levels.includes(level.id);
            const best = save.levelBest[level.id] ?? 0;
            const stars = starsFor(level, best);
            const selected = save.level === level.id;
            return (
              <div
                key={level.id}
                className={`level-card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}`}
                onClick={() => unlocked && pick(level.id)}
                role="button"
                tabIndex={unlocked ? 0 : -1}
                onKeyDown={(e) => {
                  if (unlocked && (e.key === 'Enter' || e.key === ' ')) pick(level.id);
                }}
                aria-label={`${level.name}, ${level.place}${unlocked ? '' : ', locked'}`}
              >
                <div className="level-thumb">
                  <LevelPreview theme={level.theme} />
                  {!unlocked && (
                    <span className="thumb-lock">
                      <LockIcon size={22} />
                    </span>
                  )}
                  {selected && (
                    <span className="stage-tag tag-mine">
                      <CheckIcon /> Selected
                    </span>
                  )}
                  {save.freeLevel === level.id && !selected && (
                    <span className="stage-tag tag-free">
                      <GiftIcon size={14} /> Free pick
                    </span>
                  )}
                  <span className={`level-diff diff-${level.difficulty}`}>{DIFFICULTY[level.difficulty]}</span>
                </div>
                <div className="level-body">
                  <div className="level-name">{level.name}</div>
                  <div className="level-place">
                    {level.place} · <span className="level-feature">{level.feature}</span>
                  </div>
                  {unlocked ? (
                    <div className="level-progress">
                      <span className="stars">
                        {[0, 1, 2].map((i) => (
                          <StarIcon key={i} filled={i < stars} />
                        ))}
                      </span>
                      <span className="muted">{best > 0 ? `Best ${best.toLocaleString()} m` : 'Not driven yet'}</span>
                    </div>
                  ) : (
                    <div className="level-buy">
                      {freePick && (
                        <button
                          className="btn btn-free btn-small"
                          onClick={(e) => {
                            e.stopPropagation();
                            unlock(level.id, true);
                          }}
                        >
                          <GiftIcon size={16} /> Free
                        </button>
                      )}
                      <button
                        className="btn btn-buy btn-small"
                        disabled={save.bank < level.price}
                        onClick={(e) => {
                          e.stopPropagation();
                          unlock(level.id, false);
                        }}
                      >
                        {freePick ? '' : 'Unlock '}
                        <CoinIcon size={16} /> {level.price.toLocaleString()}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <footer className="garage-foot">
          <span className="foot-hint">
            {freePick ? 'Your free level is yours to keep. The others unlock with coins.' : "Earn stars by reaching each level's goal distances."}
          </span>
          <button className="btn btn-primary btn-drive" onClick={onDrive}>
            <PlayIcon /> Drive in {current.name}
          </button>
        </footer>
      </div>
    </div>
  );
}
