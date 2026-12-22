import { logoSize, type Logo } from '@/lib/logos';

/** Logo area in rem²: about the weight of a word of copy. */
const AREA = 8;
/** Tallest a logo stands, in rem. */
const MAX_HEIGHT = 1.8;

/**
 * Where members work, as the companies' own logos: one ink, one optical
 * weight, loose on the page like words in a paragraph. A company without a
 * logo is its name.
 */
export default function Companies({ names, logos }: { names: string[]; logos: Record<string, Logo> }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-10 gap-y-9 sm:gap-x-14 sm:gap-y-12">
      {names.map((name) => {
        const logo = logos[name];
        if (!logo)
          return (
            <li key={name} className="copy text-heading">
              {name}
            </li>
          );
        const { width, height } = logoSize(logo, AREA, MAX_HEIGHT);
        return (
          <li key={name}>
            {/* A small static SVG: next/image has nothing to optimise. */}
            <img
              src={logo.src}
              alt={name}
              width={logo.width}
              height={logo.height}
              loading="lazy"
              decoding="async"
              style={{ width: `${width}rem`, height: `${height}rem` }}
            />
          </li>
        );
      })}
    </ul>
  );
}
