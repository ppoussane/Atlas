import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAME_TITLE } from '../src/config';
import { PERSIAN } from '../src/i18n';

const page = readFileSync(join(__dirname, '../index.html'), 'utf8');

interface Phone {
  saved?: string | null;
  languages?: string[];
  timeZone?: string;
  /** Reading the saved choice fails. */
  blocked?: boolean;
}

/** What the page's own script makes of a phone: the language and the side it reads from. */
function opened({ saved = null, languages = ['en-US'], timeZone = 'Europe/London', blocked = false }: Phone): string {
  const script = /<script>([\s\S]*?)<\/script>/.exec(page)![1];
  const root = { lang: 'en', dir: '' };
  const storage = {
    getItem: (key: string) => {
      if (blocked) throw new Error('storage is blocked');
      return key === 'games.lang' ? saved : null;
    },
  };
  const intl = { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone }) }) };
  new Function('document', 'localStorage', 'navigator', 'Intl', script)({ documentElement: root }, storage, { languages, language: languages[0] }, intl);
  return `${root.lang} ${root.dir}`;
}

describe('the opening page', () => {
  it('picks the language the player chose', () => {
    expect(opened({ saved: 'fa' })).toBe('fa rtl');
    expect(opened({ saved: 'en', languages: ['fa-IR'], timeZone: 'Asia/Tehran' })).toBe('en ltr');
  });

  it("goes by the phone's language without a choice: Persian too for a phone in Iran set to English", () => {
    expect(opened({})).toBe('en ltr');
    expect(opened({ languages: ['de-DE', 'en'] })).toBe('en ltr');
    expect(opened({ languages: ['en-US', 'fa-IR'] })).toBe('fa rtl');
    expect(opened({ timeZone: 'Asia/Tehran' })).toBe('fa rtl');
    expect(opened({ saved: 'something else' })).toBe('en ltr');
    expect(opened({ blocked: true, languages: ['fa'] })).toBe('fa rtl');
  });

  it("shows the game's name in both languages", () => {
    const name = (id: string) => new RegExp(`<text id="name-${id}"[^>]*>([^<]*)</text>`).exec(page)?.[1];
    expect(name('en')).toBe(GAME_TITLE.toUpperCase());
    expect(name('fa')).toBe(PERSIAN[GAME_TITLE]);
  });
});
