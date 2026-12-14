import type { Metadata } from 'next';
import { Doc, More, Title } from '@/components/Doc';
import { pages } from '@/data/site';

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
        title={<span className="accent">{copy.title}</span>}
        lede={
          <p className="copy flex flex-wrap items-center gap-x-6 gap-y-2 text-muted-foreground">
            {copy.line} <More href="/">Home</More>
          </p>
        }
      />
    </Doc>
  );
}
