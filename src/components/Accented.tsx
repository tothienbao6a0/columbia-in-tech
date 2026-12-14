import { splitAccent } from '@/lib/home-copy';

/** A headline with its ending phrase set in the accent color. */
export default function Accented({ text, accent }: { text: string; accent: string }) {
  const [lead, tail] = splitAccent(text, accent);
  return (
    <>
      {lead}
      {tail && (
        <>
          {' '}
          <span className="accent">{tail}</span>
        </>
      )}
    </>
  );
}
