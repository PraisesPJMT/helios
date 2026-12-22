import { beforeAll, describe, expect, it, vi } from 'vitest';

const data = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => void data.set(k, v),
  removeItem: (k: string) => void data.delete(k),
  key: (i: number) => [...data.keys()][i] ?? null,
  get length() {
    return data.size;
  },
});

// Imported after the stub, as the stores read localStorage when first used.
let w: typeof import('./widgets');
let calendarOptions: typeof import('./calendar').calendarOptions;
let wallpaperStore: typeof import('./wallpaper').wallpaperStore;
beforeAll(async () => {
  w = await import('./widgets');
  ({ calendarOptions } = await import('./calendar'));
  ({ wallpaperStore } = await import('./wallpaper'));
});

const onOnly = (on: Record<string, boolean>) => Object.keys(on).filter((k) => on[k]).sort();

describe('widgets', () => {
  it('starts as Helios starts: everything on but the wallpaper', () => {
    const on = w.widgetsOn();
    expect(Object.entries(on).filter(([, v]) => !v).map(([k]) => k)).toEqual(['wallpaper']);
    expect(w.isDefault(on, calendarOptions.get().home)).toBe(true);
  });

  it('turns everything off but the clock and the search bar, and undoes it', () => {
    const before = w.snapshot();
    w.turnEverythingOff();
    expect(onOnly(w.widgetsOn())).toEqual(['clock', 'search']);
    expect(calendarOptions.get().home).toBe('off');
    w.restore(before);
    expect(w.snapshot()).toEqual(before);
  });

  it('brings the calendar back on hover and the wallpaper as Ridgeline', () => {
    calendarOptions.set({ home: 'always' });
    w.setWidget('calendar', true);
    expect(calendarOptions.get().home).toBe('always');
    w.setWidget('calendar', false);
    w.setWidget('calendar', true);
    expect(calendarOptions.get().home).toBe('hover');

    wallpaperStore.set({ kind: 'upload' });
    w.setWidget('wallpaper', true);
    expect(wallpaperStore.get().kind).toBe('upload');
    w.setWidget('wallpaper', false);
    w.setWidget('wallpaper', true);
    expect(wallpaperStore.get().kind).toBe('ridgeline');
  });

  it('resets to how Helios starts', () => {
    w.turnEverythingOff();
    calendarOptions.set({ home: 'always' });
    expect(w.isDefault(w.widgetsOn(), calendarOptions.get().home)).toBe(false);
    w.resetWidgets();
    expect(w.isDefault(w.widgetsOn(), calendarOptions.get().home)).toBe(true);
    expect(wallpaperStore.get().kind).toBe('none');
  });

  it('keeps each switch in the store that owns it', () => {
    w.setWidget('glance', false);
    expect(JSON.parse(data.get('helios:home')!)).toMatchObject({ glance: false });
    w.setWidget('notes', false);
    expect(JSON.parse(data.get('helios:tools')!)).toMatchObject({ notes: false });
  });
});
