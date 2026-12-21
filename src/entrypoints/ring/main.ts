import { play, quiet, type Sound } from '@/lib/sounds';

// Chrome only: the hidden page that plays alarms, as its background worker has no sound.
browser.runtime.onMessage.addListener((message: { type: string; sound: Sound; seconds: number }) => {
  if (message.type === 'play') play(message.sound, message.seconds);
  if (message.type === 'quiet') quiet();
});
