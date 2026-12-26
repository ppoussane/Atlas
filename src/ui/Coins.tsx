import { useEffect, useState } from 'react';
import { sound } from '../game/audio/sound';
import { num, t } from '../i18n';
import { ApiFailure, api } from '../net/api';
import { billing, buyMode, buyPack, packsOnSale, PurchaseCancelled, recoverPurchases, type BuyMode } from '../net/coins';
import { COIN_PACKS, STORE_NAMES, type CoinPack } from '../net/store';
import type { RaceStoreInfo } from '../net/types';
import { loadSave } from '../storage';
import { useAccount } from './Account';
import { ChevronIcon, CoinIcon, UserIcon } from './icons';

/** The coin store: packs of coins for money, bought in the Android app through Cafe Bazaar or Myket. */
export function CoinStore({ onBack, onAccount }: { onBack: () => void; onAccount: () => void }) {
  const { account } = useAccount();
  const [bank, setBank] = useState(() => loadSave().bank);
  const [info, setInfo] = useState<RaceStoreInfo | null>(null);
  const [mode, setMode] = useState<BuyMode | null>(null);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; good?: boolean } | null>(null);
  const [popKey, setPopKey] = useState(0);
  const packs = packsOnSale(info?.packs ?? COIN_PACKS, prices);

  useEffect(() => {
    let live = true;
    (async () => {
      const got = await api.store().catch(() => null);
      if (!live) return;
      setInfo(got);
      setMode(await buyMode(got));
      const native = billing();
      if (native?.prices) {
        const res = await native.prices({ productIds: (got?.packs ?? COIN_PACKS).map((p) => p.id) }).catch(() => null);
        if (!live || !res) return;
        if (Object.keys(res.prices).length > 0) setPrices(res.prices);
        else setMode({ kind: 'closed', offline: false }); // its panel has none of the packs yet
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  // Purchases paid for earlier whose coins never arrived (the app closed mid-way).
  useEffect(() => {
    if (!account) return;
    void recoverPurchases().then((added) => {
      if (added > 0) {
        setBank(loadSave().bank);
        setMessage({ text: t('{n} coins from an earlier purchase were added.', { n: added }), good: true });
      }
    });
  }, [account]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack, busy]);

  const canBuy = mode?.kind === 'test' || (mode?.kind === 'store' && mode.ready);
  const buy = async (pack: CoinPack) => {
    if (!account) return onAccount();
    if (!mode || !canBuy) return;
    setBusy(pack.id);
    setMessage(null);
    try {
      const res = await buyPack(pack, mode);
      setBank(loadSave().bank);
      setPopKey((k) => k + 1);
      sound.play('buy');
      setMessage({ text: res.already ? t('That purchase was already added to your account.') : t('{n} coins added. Have fun!', { n: res.coins }), good: true });
    } catch (e) {
      if (e instanceof PurchaseCancelled) return;
      sound.play('denied');
      setMessage({ text: e instanceof ApiFailure || e instanceof Error ? e.message : t('The purchase didn’t go through.') });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="overlay overlay-dim">
      <div className="card card-coins">
        <div className="card-head">
          <button className="btn btn-ghost btn-back" onClick={onBack} disabled={busy !== null}>
            <ChevronIcon dir="left" /> {t('Back')}
          </button>
          <div key={popKey} className={`wallet${popKey ? ' wallet-pop' : ''}`}>
            <CoinIcon /> {num(bank)}
          </div>
        </div>
        <h2>{t('Get coins')}</h2>
        <p className="sub">{t('Coins buy cars, upgrades, paint and levels, including the ones other players make.')}</p>

        <div
          className="coin-packs"
          style={packs.length < COIN_PACKS.length ? { gridTemplateColumns: `repeat(${packs.length}, minmax(0, 190px))`, justifyContent: 'center' } : undefined}
        >
          {packs.map((p) => (
            <div key={p.id} className={`coin-pack${p.tag ? ` coin-pack-${p.tag}` : ''}`}>
              {p.tag && <span className="coin-tag">{p.tag === 'popular' ? t('Popular') : t('Best value')}</span>}
              <div className="coin-art" aria-hidden>
                {Array.from({ length: Math.min(5, 1 + COIN_PACKS.findIndex((x) => x.id === p.id)) }, (_, i) => (
                  <CoinIcon key={i} size={26} />
                ))}
              </div>
              <div className="coin-amount">{num(p.coins)}</div>
              {p.bonus > 0 ? <div className="coin-bonus">{t('+{pct} more', { pct: num(p.bonus / 100, { style: 'percent' }) })}</div> : <div className="coin-bonus coin-bonus-none">&nbsp;</div>}
              <button className="btn btn-primary btn-small coin-buy" disabled={busy !== null || (!!account && !canBuy)} onClick={() => void buy(p)}>
                {/* The store writes its own prices, in its own language. */}
                {busy === p.id ? t('One moment…') : prices[p.id] || t('{n} Toman', { n: p.priceToman })}
              </button>
            </div>
          ))}
        </div>

        {message && (
          <p className={message.good ? 'coin-message good' : 'form-error'} role="status">
            {message.text}
          </p>
        )}
        {!account ? (
          <div className="coin-note">
            <span>{t('Sign in first: the coins you buy are kept in your account, on every device.')}</span>
            <button className="btn btn-small btn-primary" onClick={onAccount}>
              <UserIcon /> {t('Sign in')}
            </button>
          </div>
        ) : mode?.kind === 'test' ? (
          <p className="coin-note">{t('Test store: this server takes made-up purchases, so these packs are free. Real ones are bought in the Android app.')}</p>
        ) : mode?.kind === 'closed' ? (
          <p className="coin-note">{mode.offline ? t("Can't reach the server. Check your connection.") : t("Coins can't be bought right now. Try again later.")}</p>
        ) : mode?.kind === 'store' && !mode.ready ? (
          <p className="coin-note">{t('Install {store} and sign in to it to buy coins.', { store: t(STORE_NAMES[mode.store]) })}</p>
        ) : mode?.kind === 'store' ? (
          <p className="coin-note">{t('Paid through {store}. Prices include tax.', { store: t(STORE_NAMES[mode.store]) })}</p>
        ) : mode ? (
          <p className="coin-note">{t('Coins are sold in the Jaddeh app for Android, from Cafe Bazaar and Myket.')}</p>
        ) : null}
      </div>
    </div>
  );
}
