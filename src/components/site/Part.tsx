import type { ReactNode } from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';

/*
 * The one layout of Home and About. A section opens the way a stop on About's
 * flight does, on the same left edge: a small label, a line, a sentence. What
 * it has to show stands beside that from a laptop up, and the words wait beside it
 * until it has gone by; before that size it stands under them.
 */
type Props = {
  id?: string;
  /** Left out where the line is itself the name of the part. */
  label?: string;
  line: ReactNode;
  note?: ReactNode;
  /** A piece of the pictures' world, standing under the words. */
  cut?: Cut;
  /** What it shows goes the full width under the words, not beside them. */
  wide?: boolean;
  children?: ReactNode;
};

export default function Part({ id, label, line, note, cut, wide, children }: Props) {
  return (
    <section id={id} className={cn('axis grid gap-x-8 gap-y-12', !wide && 'lg:grid-cols-2')} data-reveal>
      <header className={wide ? undefined : 'lg:sticky lg:top-28 lg:self-start lg:pb-2'}>
        {label && <p className="label">{label}</p>}
        <h2 className={cn('line', label && 'mt-3')}>{line}</h2>
        {note && <div className="copy mt-5 max-w-[24em] text-balance text-muted-foreground">{note}</div>}
        {cut && <Cutout cut={cut} className="mt-12 max-w-[26rem]" sizes="26rem" />}
      </header>
      {children && <div className={cn('min-w-0', !wide && 'max-w-[45rem] lg:pt-[2.6rem]')}>{children}</div>}
    </section>
  );
}

export type Cut = { src: string; width: number; height: number };
/** A small scene, made as the big pictures are (scripts/render/cuts.py). The words beside it say what it is, so it says nothing itself. */
export function Cutout({ cut, className, sizes }: { cut: Cut; className?: string; sizes: string }) {
  return <Image {...cut} alt="" sizes={sizes} className={cn('h-auto w-full select-none', className)} draggable={false} />;
}

/** The parts of a page, one breath apart, and the same breath after the picture above them. */
export function Parts({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-28 pt-28 sm:gap-40 sm:pt-40">{children}</div>;
}

/** Everything a page lists reads the same: a name with its detail, then a sentence, then perhaps where to go. */
export function Entry({ id, title, detail, above, children, more }: { id?: string; above?: ReactNode; title: ReactNode; detail?: ReactNode; children?: ReactNode; more?: ReactNode }) {
  return (
    <li id={id} className="copy max-w-[30em]">
      {above && <div className="mb-6 flex items-end sm:aspect-[15/14]">{above}</div>}
      <h3 className="text-heading">{title}{detail && <span className="text-muted-foreground">{' '}{detail}</span>}</h3>
      {children && <p className="text-muted-foreground">{children}</p>}
      {more && <p className="mt-1">{more}</p>}
    </li>
  );
}
