import { useEffect } from 'react';
import { play, quiet, type Sound, SOUNDS } from '@/lib/sounds';
import { Chip } from '../ui/controls';

/** Picking a sound plays it once. */
export function SoundChips({ value, onChange }: { value: Sound; onChange: (sound: Sound) => void }) {
  useEffect(() => quiet, []);
  return (
    <div className="flex flex-wrap gap-2">
      {(Object.keys(SOUNDS) as Sound[]).map((sound) => (
        <Chip
          key={sound}
          selected={value === sound}
          onClick={() => {
            play(sound, 1);
            onChange(sound);
          }}
        >
          {SOUNDS[sound]}
        </Chip>
      ))}
    </div>
  );
}
