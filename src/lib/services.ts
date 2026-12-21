import { drive } from './drive';
import { github } from './github';
import { syncOptions } from './sync';

export const services = [github, drive];
export { syncOptions };

/** Runs once in every tab. */
export function watchSync() {
  const stops = services.map((s) => s.watch());
  return () => stops.forEach((stop) => stop());
}
