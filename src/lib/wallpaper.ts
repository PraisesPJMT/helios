import { useEffect, useState } from 'react';
import ridgeline from '@/assets/wallpapers/ridgeline.svg';
import { access } from './list-store';
import { createStore } from './store';

/** none: the theme's own colour. daily: a new landscape from Unsplash each day. */
export type WallpaperKind = 'none' | 'ridgeline' | 'upload' | 'daily';

export const wallpaperStore = createStore('helios:wallpaper', {
  kind: 'none' as WallpaperKind,
  /** Darkens the picture between sunset and sunrise. */
  dim: true,
  /** Softens a busy picture. */
  blur: false,
});
export type WallpaperOptions = ReturnType<typeof wallpaperStore.get>;

export const BUILT_IN = { ridgeline: { name: 'Ridgeline', url: ridgeline } };

// ---- An uploaded picture. Kept in this browser only: pictures are large, and every computer can have its own.

const UPLOAD = 'wallpaper';
/** Large enough for a 4K screen once blurred or not, small enough to load at once. */
export const LONGEST_SIDE = 2560;

interface Saved {
  id: string;
  blob: Blob;
}

/** The size a picture is shrunk to, keeping its shape. Never made larger. */
export function fitWithin(width: number, height: number, longest = LONGEST_SIDE) {
  const scale = Math.min(1, longest / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Shrinks the picture and keeps it. Throws if the file is not a picture the browser can read. */
export async function saveUpload(file: Blob): Promise<void> {
  const bitmap = await createImageBitmap(file);
  const { width, height } = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.86));
  if (!blob) throw new Error('The picture could not be made smaller');
  await access<Saved>(UPLOAD, () => [{ id: UPLOAD, blob }]);
  uploadChanged.forEach((l) => l());
}

export const readUpload = async () => (await access<Saved>(UPLOAD))?.[0]?.blob;

const uploadChanged = new Set<() => void>();

/** An address for the uploaded picture, while the component that asked is shown. */
export function useUpload(wanted = true): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!wanted) return;
    let current: string | undefined;
    let live = true;
    const load = () =>
      void readUpload().then((blob) => {
        if (!live) return;
        if (current) URL.revokeObjectURL(current);
        current = blob && URL.createObjectURL(blob);
        setUrl(current);
      }, () => setUrl(undefined));
    load();
    uploadChanged.add(load);
    return () => {
      live = false;
      uploadChanged.delete(load);
      if (current) URL.revokeObjectURL(current);
    };
  }, [wanted]);
  return wanted ? url : undefined;
}

// ---- A new picture every day, from Unsplash

/** Unsplash asks for a key; without one the daily picture is not offered. See the README. */
const UNSPLASH_KEY: string = import.meta.env.WXT_UNSPLASH_KEY ?? '';
export const canUseDaily = () => UNSPLASH_KEY !== '';

export interface DailyPhoto {
  /** The day it was fetched for, as in "2026-12-22". */
  day: string;
  url: string;
  /** Unsplash asks that the photographer be named, with links back. */
  author: string;
  authorLink: string;
}
/** Kept on this computer: each one fetches its own. */
export const dailyStore = createStore<{ photo: DailyPhoto | null }>('helios:daily-photo', { photo: null });

const UTM = 'utm_source=helios&utm_medium=referral';
const withUtm = (link: string) => `${link}${link.includes('?') ? '&' : '?'}${UTM}`;
export const UNSPLASH_LINK = withUtm('https://unsplash.com/');

const two = (n: number) => String(n).padStart(2, '0');
export const today = (now: Date) => `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;

interface UnsplashPhoto {
  urls?: { raw?: string };
  user?: { name?: string; links?: { html?: string } };
  links?: { download_location?: string };
}

/** Reads what Unsplash sent. Null when it is not a photo. */
export function photoFrom(json: unknown, day: string, width: number): DailyPhoto | null {
  const p = json as UnsplashPhoto | null;
  const raw = p?.urls?.raw;
  const author = p?.user?.name;
  const page = p?.user?.links?.html;
  if (!raw?.startsWith('https://images.unsplash.com/') || !author || !page?.startsWith('https://unsplash.com/')) return null;
  const size = `w=${Math.min(LONGEST_SIDE, Math.ceil(width / 100) * 100)}&q=80&fm=jpg&fit=max`;
  return { day, url: `${raw}${raw.includes('?') ? '&' : '?'}${size}`, author, authorLink: withUtm(page) };
}

let fetching: Promise<void> | undefined;

/** Fetches today's picture, once a day, whichever tab asks first. Keeps yesterday's if Unsplash does not answer. */
export function freshDaily(now = new Date()): Promise<void> {
  const day = today(now);
  if (!canUseDaily() || dailyStore.get().photo?.day === day) return Promise.resolve();
  fetching ??= (async () => {
    try {
      const headers = { Authorization: `Client-ID ${UNSPLASH_KEY}`, 'Accept-Version': 'v1' };
      const res = await fetch('https://api.unsplash.com/photos/random?query=landscape&orientation=landscape&content_filter=high', { headers });
      if (!res.ok) return;
      const json: UnsplashPhoto = await res.json();
      const photo = photoFrom(json, day, screen.width * devicePixelRatio);
      if (!photo) return;
      dailyStore.set({ photo });
      // Unsplash counts a picture used as a wallpaper as a download.
      const counted = json.links?.download_location;
      if (counted?.startsWith('https://api.unsplash.com/')) void fetch(counted, { headers }).catch(() => undefined);
    } catch {
      // Offline: yesterday's picture stays until the next tab.
    } finally {
      fetching = undefined;
    }
  })();
  return fetching;
}
