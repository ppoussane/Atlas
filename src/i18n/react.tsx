import { Fragment, type ReactNode } from 'react';
import { isFa, shown, t } from '.';

/**
 * Like t(), for a sentence with parts of the screen inside it (a bold name, a button): `{name}` places in the
 * translated text are filled with the nodes in `parts`, wherever the language puts them.
 */
export function tx(text: string, parts: Record<string, ReactNode>): ReactNode {
  const pieces = t(text).split(/\{(\w+)\}/g);
  return pieces.map((p, i) => {
    if (i % 2 === 0) return p;
    const v = parts[p];
    const node = typeof v === 'number' || typeof v === 'string' ? shown(v) : v;
    // <bdi> keeps a name or number written left to right in its place inside a Persian sentence.
    return <Fragment key={i}>{isFa ? <bdi>{node}</bdi> : node}</Fragment>;
  });
}
