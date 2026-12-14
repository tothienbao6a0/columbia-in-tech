import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { TONES, toneBackground, toneFor } from '@/lib/palette';
import { cn } from '@/lib/utils';

/**
 * Organizer avatar: initials on a tone from the site palette (stable per
 * name), or a photo when one is supplied. Renders statically; hydrate it
 * (client:visible) only when there is a photo, since Radix shows the image
 * after it loads on the client.
 */
interface Props {
  name: string;
  initials: string;
  photo?: string;
  className?: string;
}

export default function MemberAvatar({ name, initials, photo, className }: Props) {
  const tone = toneFor(name);
  return (
    <Avatar className={cn('size-14 after:hidden sm:size-16', className)}>
      {photo && <AvatarImage src={photo} alt={name} />}
      <AvatarFallback
        className="text-base font-medium tracking-[-0.02em]"
        style={{ backgroundImage: toneBackground(tone), color: TONES[tone].fg }}
        aria-hidden={photo ? undefined : true}
      >
        {initials}
      </AvatarFallback>
    </Avatar>
  );
}
