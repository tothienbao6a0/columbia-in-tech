import type { CSSProperties } from 'react';
import { Avatar, AvatarFallback } from '../ui/avatar';

/**
 * shadcn Avatar with initials on a palette tone. Composed in React because Astro
 * renders each React component as its own root, so AvatarFallback cannot sit
 * in Avatar's context when nested from an .astro file.
 */
export default function InitialsAvatar({ text, style }: { text: string; style: CSSProperties }) {
  return (
    <Avatar className="size-11 after:hidden" aria-hidden="true">
      <AvatarFallback className="text-[0.8rem] font-medium tracking-tight" style={style}>
        {text}
      </AvatarFallback>
    </Avatar>
  );
}
