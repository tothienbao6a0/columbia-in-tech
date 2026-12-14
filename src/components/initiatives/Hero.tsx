/** Centered title and a pill jump nav in the header's pill language. */
export default function Hero({ items }: { items: { id: string; label: string }[] }) {
  return (
    <section className="shell flex flex-col items-center pb-8 pt-40 text-center sm:pb-12 sm:pt-52">
      <h1 className="display max-w-4xl animate-rise text-[2.75rem] sm:text-7xl lg:text-[5.5rem]">
        Programs for <span className="accent">what&rsquo;s next.</span>
      </h1>

      <nav
        aria-label="On this page"
        className="mt-12 w-full max-w-full animate-rise sm:mt-16 sm:w-auto"
        style={{ animationDelay: '120ms' }}
      >
        <ul className="mx-auto flex max-w-sm flex-wrap items-center justify-center gap-2 sm:w-fit sm:max-w-none sm:flex-nowrap sm:gap-0.5 sm:rounded-full sm:bg-surface/80 sm:p-1 sm:shadow-[var(--shadow-soft)] sm:backdrop-blur-xl">
          {items.map((item) => (
            <li key={item.id} className="shrink-0">
              {/* In-page anchor: a plain <a> keeps native hash scrolling. */}
              <a
                href={`#${item.id}`}
                className="inline-flex h-11 items-center rounded-full bg-surface px-4 text-sm text-muted-foreground transition-[color,background-color,box-shadow] duration-200 hover:bg-background hover:text-foreground hover:shadow-[var(--shadow-soft)] sm:h-9 sm:bg-transparent sm:hover:bg-background"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}
