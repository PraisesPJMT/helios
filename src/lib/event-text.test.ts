import { describe, expect, it } from 'vitest';
import { readEventText } from './event-text';

// A Monday.
const now = new Date(2026, 11, 21, 10, 42);
const read = (text: string) => {
  const { title, date, start, end } = readEventText(text, now);
  return [title, date?.slice(5), start, end];
};

describe('typing an event', () => {
  it.each([
    ['Pair on webhook worker tomorrow 3pm', ['Pair on webhook worker', '12-22', 900, 960]],
    ['Lunch with Ada on Friday at 12:30', ['Lunch with Ada', '12-25', 750, 810]],
    ['Retro 3-4pm', ['Retro', undefined, 900, 960]],
    ['Workshop 11-1pm today', ['Workshop', '12-21', 660, 780]],
    ['Demo from 14:00 to 15:30', ['Demo', undefined, 840, 930]],
    ['Dentist 5 January 9am', ['Dentist', '01-05', 540, 600]],
    ['Party Dec 31st 11pm', ['Party', '12-31', 1380, 0]],
    ['Call mum at noon', ['Call mum', undefined, 720, 780]],
    ['Planning monday', ['Planning', '12-28', undefined, undefined]],
    ['Planning next friday', ['Planning', '01-01', undefined, undefined]],
    ['Out of office 24 dec', ['Out of office', '12-24', undefined, undefined]],
  ])('%s', (text, expected) => expect(read(text)).toEqual(expected));

  it.each([
    'Review 3 designs', 'Release v2.4', '1:1 with Tunde', 'Read chapters 3 to 5', 'Book 2 rooms', 'May planning', 'Pay 31 February',
    'Sunset walk', 'Meet at 25:00',
  ])('leaves "%s" alone', (text) => expect(read(text)).toEqual([text, undefined, undefined, undefined]));

  it('keeps the words when a date is all there is', () => {
    expect(read('tomorrow')).toEqual(['tomorrow', '12-22', undefined, undefined]);
  });
  it('moves a day that has passed to next year', () => {
    expect(readEventText('Trip 3 march', now).date).toBe('2027-03-03');
  });
});
