import type { CSSProperties } from 'react';
import { splitAccent } from '@/lib/home-copy';

/**
 * Text as words, each its own span numbered from `from` (`--i`), so a page
 * title can rise in word by word (`.title-words`, global.css). Anywhere else
 * the spans are plain inline text. The spaces stay text, so lines wrap as before.
 */
export function Words({ text, from = 0 }: { text: string; from?: number }) {
  let n = from;
  return (
    <>
      {text.split(/(\s+)/).map((part, i) =>
        !part || /^\s+$/.test(part) ? (
          part
        ) : (
          <span key={i} className="w" style={{ '--i': n++ } as CSSProperties}>
            {part}
          </span>
        ),
      )}
    </>
  );
}

const count = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** A headline with its ending phrase set in the accent color. */
export default function Accented({ text, accent }: { text: string; accent: string }) {
  const [lead, tail] = splitAccent(text, accent);
  return (
    <>
      <Words text={lead} />
      {tail && (
        <>
          {' '}
          <span className="accent">
            <Words text={tail} from={count(lead)} />
          </span>
        </>
      )}
    </>
  );
}
