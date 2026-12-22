import { describe, expect, it } from 'vitest';
import { type Alarm, alarmDetail, meetingName, ringTitle } from './alarms';
import { formatDateAs } from './clock';

describe('date formats', () => {
  const d = new Date(2026, 11, 21);
  it('writes the date in each way', () => {
    expect(formatDateAs(d, 'iso')).toBe('2026-12-21');
    expect(formatDateAs(d, 'long', 'en-GB')).toMatch(/^Monday,? 21 December$/);
    expect(formatDateAs(d, 'numeric', 'en-GB')).toMatch(/21\/12\/2026/);
  });
});

describe('alarms before a meeting', () => {
  const alarm: Alarm = { id: 'a', name: 'Stand-up', time: 685, days: [1, 2, 3, 4, 5], sound: 'chime', onArc: true, on: true, saved: 0, early: 5 } as Alarm;
  it('says how early it rings, and what starts', () => {
    expect(alarmDetail(alarm, new Date(2026, 11, 21, 9), true)).toBe('Weekdays, 5 minutes early');
    expect(ringTitle(alarm)).toBe('Stand-up starts in 5 minutes');
    expect(ringTitle({ name: '', early: undefined })).toBe('Alarm');
  });
  it('names the meeting site', () => {
    expect(meetingName('https://meet.google.com/abc-defg-hij')).toBe('Meet');
    expect(meetingName('https://us02web.zoom.us/j/1')).toBe('Zoom');
    expect(meetingName('not a link')).toBe('Meeting');
  });
});
