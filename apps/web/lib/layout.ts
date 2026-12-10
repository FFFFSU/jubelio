// Height for pages whose table body scrolls instead of the page: the viewport minus the layout's
// pb-6, and on mobile also the top bar (h-14, border included).
export const FILL_VIEWPORT = 'h-[calc(100dvh-5rem)] min-h-96 md:h-[calc(100dvh-1.5rem)]';

// Scrolls every table body on the page (shadcn's scrolling table container) back to the top.
// Done through the DOM so it also works when the page index doesn't change (already on page 1).
export function scrollTablesToTop() {
  document
    .querySelectorAll('[data-slot="table-container"]')
    .forEach((el) => el.scrollTo({ top: 0, behavior: 'smooth' }));
}
