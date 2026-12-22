import { describe, expect, it } from 'vitest';
import { fitWithin, photoFrom, today } from './wallpaper';

describe('wallpaper', () => {
  it('shrinks large pictures and leaves small ones', () => {
    expect(fitWithin(6000, 4000)).toEqual({ width: 2560, height: 1707 });
    expect(fitWithin(3000, 5000)).toEqual({ width: 1536, height: 2560 });
    expect(fitWithin(1200, 800)).toEqual({ width: 1200, height: 800 });
  });

  it('reads an Unsplash photo, and nothing else', () => {
    const photo = {
      urls: { raw: 'https://images.unsplash.com/photo-1?ixid=abc' },
      user: { name: 'Ada Lens', links: { html: 'https://unsplash.com/@ada' } },
    };
    expect(photoFrom(photo, '2026-12-22', 2880)).toEqual({
      day: '2026-12-22',
      url: 'https://images.unsplash.com/photo-1?ixid=abc&w=2560&q=80&fm=jpg&fit=max',
      author: 'Ada Lens',
      authorLink: 'https://unsplash.com/@ada?utm_source=helios&utm_medium=referral',
    });
    expect(photoFrom(photo, '2026-12-22', 1440)!.url).toContain('w=1500');
    expect(photoFrom({ ...photo, urls: { raw: 'https://evil.example/x.jpg' } }, 'd', 1440)).toBeNull();
    expect(photoFrom({ errors: ['Rate Limit Exceeded'] }, 'd', 1440)).toBeNull();
  });

  it('names the day', () => expect(today(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05'));
});
