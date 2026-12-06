import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PERSIAN } from '../src/i18n';
import { FA_GAME } from '../src/i18n/fa-game';
import { FA_UI } from '../src/i18n/fa-ui';

const SRC = join(__dirname, '../src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(ts|tsx)$/.test(name) && !name.endsWith('.test.ts') ? [path] : [];
  });
}

/** The English texts given to t('…') and tx('…') as plain strings in the code. */
function textsInCode(): { text: string; file: string }[] {
  const out: { text: string; file: string }[] = [];
  const call = /\b(?:t|tx)\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;
  for (const file of files(SRC)) {
    if (file.includes('/i18n/')) continue;
    const code = readFileSync(file, 'utf8');
    for (const m of code.matchAll(call)) {
      if (m[1] === '`' && m[2].includes('${')) throw new Error(`${file}: t() needs a fixed text, with {name} places instead of \${…}: ${m[2]}`);
      out.push({ text: m[2].replace(/\\n/g, '\n').replace(/\\(.)/g, '$1'), file: file.slice(SRC.length + 1) });
    }
  }
  return out;
}

const places = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('Persian', () => {
  it('has every text the code shows', () => {
    const missing = textsInCode().filter(({ text }) => !(text in PERSIAN));
    expect(missing.map(({ text, file }) => `${file}: ${text}`)).toEqual([]);
  });

  it('fills in the same places as the English', () => {
    const wrong = Object.entries(PERSIAN).filter(([en, fa]) => places(en).join() !== places(fa).join());
    expect(wrong).toEqual([]);
  });

  it('is written with Persian letters (ی and ک, not the Arabic ones) and has no English left over', () => {
    const arabic = Object.entries(PERSIAN).filter(([, fa]) => /[يكة]/.test(fa));
    expect(arabic).toEqual([]);
    const untranslated = Object.entries(PERSIAN).filter(([en, fa]) => fa.trim() === '' || (fa === en && /[a-z]{3}/i.test(en)));
    expect(untranslated).toEqual([]);
  });

  it('translates a text the same way in both tables', () => {
    const clash = Object.keys(FA_UI).filter((en) => en in FA_GAME && FA_UI[en] !== FA_GAME[en]);
    expect(clash).toEqual([]);
  });
});
