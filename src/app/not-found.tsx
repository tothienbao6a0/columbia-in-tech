import type { Metadata } from 'next';
import stairs from '../../public/art/stairs.webp';
import Plate from '@/components/Plate';
import { Words } from '@/components/Accented';
import { Doc, More, Title } from '@/components/Doc';
import { art, pages } from '@/data/site';

export const metadata: Metadata = {
  title: 'Not found',
  description: 'This page does not exist.',
};

export default function NotFound() {
  const copy = pages.notFound;
  return (
    <Doc className="min-h-[60dvh]">
      <Title
        label={copy.label}
        title={
          <span className="accent">
            <Words text={copy.title} />
          </span>
        }
        lede={
          <p className="copy flex flex-wrap items-center gap-x-6 gap-y-2 text-muted-foreground">
            {copy.line} <More href="/">Home</More>
          </p>
        }
      />

      <Plate src={stairs} alt={art.stairs} lead className="-mt-10 sm:-mt-24" />
    </Doc>
  );
}
