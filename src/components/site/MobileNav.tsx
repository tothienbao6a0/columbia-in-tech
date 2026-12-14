'use client';


import { Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';

type Item = { label: string; href: string };

export default function MobileNav({ items, current }: { items: Item[]; current: string }) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="size-11 rounded-full md:hidden" aria-label="Open menu">
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="top" className="rounded-b-[2rem] bg-background px-5 pb-8 pt-4 shadow-[var(--shadow-float)]">
        <SheetHeader className="px-0">
          <SheetTitle className="label text-left">Menu</SheetTitle>
        </SheetHeader>
        <nav aria-label="Mobile">
          <ul className="grid gap-1">
            {[{ label: 'Home', href: '/' }, ...items].map((item) => {
              const active = item.href === '/' ? current === '/' : current.startsWith(item.href);
              return (
                <li key={item.href}>
                  <SheetClose asChild>
                  <a
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className="flex min-h-12 items-center rounded-2xl px-4 text-2xl font-medium tracking-tight transition-colors hover:bg-surface aria-[current=page]:bg-surface"
                  >
                    {item.label}
                  </a>
                  </SheetClose>
                </li>
              );
            })}
          </ul>
          <SheetClose asChild>
            <Button asChild size="lg" className="mt-4 h-12 w-full rounded-full text-base">
              <a href="/membership#join">Join</a>
            </Button>
          </SheetClose>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
