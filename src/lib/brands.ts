// Drawn into the page rather than loaded as images, so the one-colour marks follow the theme.
const FILES = import.meta.glob<string>('../assets/brands/*.svg', { query: '?raw', import: 'default', eager: true });

/** Each brand's SVG, by file name. */
export const BRANDS: Record<string, string | undefined> = Object.fromEntries(
  Object.entries(FILES).map(([path, svg]) => [path.split('/').pop()!.replace('.svg', ''), svg]),
);
