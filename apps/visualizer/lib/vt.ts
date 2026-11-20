/**
 * View-transition names shared across pages: a card on the home page and the headline of
 * the page it opens carry the same name, so the browser morphs one into the other.
 */
export const vtName = (href: string) => `algo${href.replace(/[^a-z0-9]+/gi, "-")}`;
