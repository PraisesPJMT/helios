const rad = Math.PI / 180;
const DAY_MS = 86_400_000;
const UNIX_EPOCH_JD = 2_440_587.5;
const J2000 = 2_451_545;

/**
 * Sunrise and sunset for a calendar day, good to about a minute. Worked out here so the
 * location never has to be sent anywhere. Near the poles the sun may stay up or down all day.
 * https://en.wikipedia.org/wiki/Sunrise_equation
 */
export function sunTimes(day: Date, lat: number, lon: number): { rise: Date; set: Date } | 'up' | 'down' {
  const noon = Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), 12) / DAY_MS + UNIX_EPOCH_JD;
  const n = noon - J2000 - lon / 360;
  const anomaly = (357.5291 + 0.98560028 * n) * rad;
  const centre =
    1.9148 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly) + 0.0003 * Math.sin(3 * anomaly);
  const ecliptic = anomaly + (centre + 180 + 102.9372) * rad;
  const transit = J2000 + n + 0.0053 * Math.sin(anomaly) - 0.0069 * Math.sin(2 * ecliptic);
  const sinDec = Math.sin(ecliptic) * Math.sin(23.4397 * rad);
  const cosDec = Math.cos(Math.asin(sinDec));
  // -0.833 degrees: the sun's upper edge, seen through the bend of the atmosphere.
  const cosHour =
    (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * sinDec) / (Math.cos(lat * rad) * cosDec);
  if (cosHour < -1) return 'up';
  if (cosHour > 1) return 'down';
  const half = Math.acos(cosHour) / (2 * Math.PI);
  const toDate = (jd: number) => new Date((jd - UNIX_EPOCH_JD) * DAY_MS);
  return { rise: toDate(transit - half), set: toDate(transit + half) };
}
