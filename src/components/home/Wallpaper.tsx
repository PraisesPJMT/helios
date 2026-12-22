import { useEffect } from 'react';
import { appearanceStore, dayArc, NIGHT_THEMES, placeStore } from '@/lib/appearance';
import { useNow } from '@/lib/use-now';
import { useTheme } from '@/lib/use-theme';
import { BUILT_IN, canUseDaily, dailyStore, freshDaily, UNSPLASH_LINK, useUpload, wallpaperStore } from '@/lib/wallpaper';

/** The picture behind Home, if there is one to show. */
export function useWallpaper(): string | undefined {
  const { kind } = wallpaperStore.use();
  const { photo } = dailyStore.use();
  const upload = useUpload(kind === 'upload');
  const daily = kind === 'daily' && canUseDaily();
  useEffect(() => {
    if (daily) void freshDaily();
  }, [daily]);
  if (kind === 'ridgeline') return BUILT_IN.ridgeline.url;
  if (kind === 'upload') return upload;
  if (daily) return photo?.url;
  return undefined;
}

/**
 * The picture, behind everything. A light theme washes it with its own colour so dark text stays readable;
 * dim darkens it from sunset to sunrise.
 */
export function WallpaperBackdrop({ url }: { url: string }) {
  const { kind, dim, blur } = wallpaperStore.use();
  const { photo } = dailyStore.use();
  const theme = useTheme();
  const appearance = appearanceStore.use();
  const { place } = placeStore.use();
  const now = useNow();
  const dark = theme in NIGHT_THEMES;
  const night = !dayArc(appearance, now, place).sunUp;

  return (
    <>
      <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden">
        <img src={url} alt="" className={`size-full object-cover ${blur ? 'scale-105 blur-lg' : ''}`} />
        {!dark && <div data-wash className="bg-canvas absolute inset-0 opacity-45" />}
        {dim && night && <div data-dim className="absolute inset-0 bg-black/35" />}
      </div>
      {kind === 'daily' && photo?.url === url && (
        // Unsplash asks that its photographers be named.
        <p className="text-secondary fixed right-8 bottom-1 text-[11px]/[1.4] font-medium">
          Photo by{' '}
          <a href={photo.authorLink} className="hover:text-primary underline underline-offset-2">{photo.author}</a> on{' '}
          <a href={UNSPLASH_LINK} className="hover:text-primary underline underline-offset-2">Unsplash</a>
        </p>
      )}
    </>
  );
}
