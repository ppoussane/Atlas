/**
 * The game's languages: English and Persian (فارسی). The language stays the same while the page is open:
 * switching saves the choice and reloads, so every screen, canvas text and font starts again in the new one.
 *
 * Texts are written in English in the code and shown through t(). The Persian for each comes from the tables
 * in fa-ui.ts and fa-game.ts, keyed by the English text; a text without a translation shows in English.
 * test/i18n.test.ts checks that every t('…') in the code has its Persian.
 */
import { FA_GAME } from './fa-game';
import { FA_UI } from './fa-ui';

export type Lang = 'en' | 'fa';

/** Saved choice. Matchday on the same site reads the same key, so picking a language there carries over. */
export const LANG_KEY = 'games.lang';

function detect(): Lang {
  // Tests check the English texts, wherever the computer running them is.
  if (import.meta.env.MODE === 'test') return 'en';
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'en' || saved === 'fa') return saved;
  } catch {
    // storage blocked: fall through
  }
  try {
    const langs = navigator.languages?.length ? navigator.languages : [navigator.language ?? ''];
    if (langs.some((l) => /^fa\b/i.test(l))) return 'fa';
    // In Iran: many phones there are set to English, but the players read Persian.
    if (Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Tehran') return 'fa';
  } catch {
    // no language or time zone support
  }
  return 'en';
}

export const lang: Lang = detect();
export const isFa = lang === 'fa';

const FA: Readonly<Record<string, string>> = { ...FA_GAME, ...FA_UI };

/** Saves the language and reloads the game in it. */
export function setLang(next: Lang): void {
  if (next === lang) return;
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch {
    // storage blocked: the reload detects the language again
  }
  location.reload();
}

/** Writes a number in the language's digits: 1,250 or ۱٬۲۵۰. */
export function num(n: number, opts?: Intl.NumberFormatOptions): string {
  return n.toLocaleString(isFa ? 'fa-IR' : 'en-US', opts);
}

/** Western digits in a text as Persian ones, in Persian (for numbers that come already written). */
export function digits(s: string): string {
  return isFa ? s.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]) : s;
}

export type Vars = Record<string, string | number>;

/**
 * The text in the player's language, with {name} filled in from `vars`. Numbers are written with num(). In
 * Persian each filled-in value is kept apart from the words around it (Unicode isolates), so a name or number
 * written left to right sits in the right place inside a right-to-left sentence.
 */
export function t(text: string, vars?: Vars): string {
  const s = isFa ? (FA[text] ?? text) : text;
  return vars ? fill(s, vars) : s;
}

/** A value for a filled-in place, as text. */
export const shown = (v: string | number): string => (typeof v === 'number' ? num(v) : v);

/** A filled-in value, isolated from its surroundings in Persian. */
export const isolate = (s: string): string => (isFa ? `⁨${s}⁩` : s);

function fill(s: string, vars: Vars): string {
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? isolate(shown(vars[k])) : m));
}

/** The Persian table, for tests. */
export const PERSIAN = FA;
