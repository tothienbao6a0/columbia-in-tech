import Image, { type StaticImageData } from 'next/image';
import { cn } from '@/lib/utils';

/**
 * A plate: a view of the hero's own world (rendered by src/components/walk,
 * a held camera pose), full bleed. Its mint sky dissolves up into the paper
 * and its ground fades down into the page, so the world sits in the page
 * rather than in a frame. Where the browser has scroll timelines the picture
 * drifts slowly against the scroll (off under reduced motion).
 *
 * `lead` marks the page's opening plate: loaded eagerly, it is the LCP.
 */
export default function Plate({
  src,
  alt,
  lead = false,
  className,
}: {
  src: StaticImageData;
  alt: string;
  lead?: boolean;
  className?: string;
}) {
  return (
    <figure className={cn('plate relative left-1/2 w-screen -translate-x-1/2 overflow-hidden', className)} data-reveal>
      <Image
        src={src}
        alt={alt}
        sizes="100vw"
        loading={lead ? 'eager' : 'lazy'}
        fetchPriority={lead ? 'high' : undefined}
        className="plate-img h-[clamp(18rem,46vw,52rem)] w-full object-cover object-[50%_64%]"
      />
    </figure>
  );
}
