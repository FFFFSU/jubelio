// Sticky title bar with the page's primary actions. It sits inside the layout's max-width wrapper,
// and -mx-4/px-4 lets its background cover the wrapper's padding so content can't peek past it.
// The bottom rule is inset by the same padding (the after: line), so it lines up with the content.
// top-14 on mobile: it sticks below the sticky mobile bar (h-14) from the (app) layout.
// min-h-16 is the height the products filter column's sticky offset assumes.
// onTitleClick makes the title a button ("back to the start": scroll up, or page 1).
export function PageHeader({
  title,
  onTitleClick,
  children,
}: {
  title: string;
  onTitleClick?: () => void;
  children?: React.ReactNode;
}) {
  return (
    <header className="sticky top-14 z-20 md:top-0 -mx-4 mb-6 flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-3 bg-background px-4 py-3 after:absolute after:inset-x-4 after:bottom-0 after:h-px after:bg-border">
      <h1 className="text-2xl font-semibold">
        {onTitleClick ? (
          <button
            type="button"
            onClick={onTitleClick}
            className="cursor-pointer rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {title}
          </button>
        ) : (
          title
        )}
      </h1>
      {children && <div className="flex gap-2">{children}</div>}
    </header>
  );
}
