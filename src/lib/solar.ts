/**
 * Sun position helpers for the map: sub-solar point, day/night terminator and
 * the night-side polygon. Accurate to a fraction of a degree, which is plenty
 * for a world map.
 */

const RAD = Math.PI / 180;

/** Sub-solar point (where the sun is overhead) for `date`. */
export function subsolarPoint(date: Date): { lat: number; lon: number } {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const n = jd - 2451545.0;
  const L = (280.46 + 0.9856474 * n) % 360; // mean longitude
  const g = ((357.528 + 0.9856003 * n) % 360) * RAD; // mean anomaly
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD; // ecliptic longitude
  const epsilon = (23.439 - 0.0000004 * n) * RAD; // obliquity
  const decl = Math.asin(Math.sin(epsilon) * Math.sin(lambda));
  const ra = Math.atan2(Math.cos(epsilon) * Math.sin(lambda), Math.cos(lambda));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24; // hours
  let lon = (ra / RAD - gmst * 15) % 360;
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  return { lat: decl / RAD, lon };
}

/** Terminator line: latitude where the sun is on the horizon, for each longitude. */
export function terminatorLine(date: Date, step = 2): [number, number][] {
  const sun = subsolarPoint(date);
  const tanDecl = Math.tan((Math.abs(sun.lat) < 0.01 ? 0.01 : sun.lat) * RAD);
  const pts: [number, number][] = [];
  for (let lon = -180; lon <= 180; lon += step) {
    const lat = Math.atan(-Math.cos((lon - sun.lon) * RAD) / tanDecl) / RAD;
    pts.push([lat, lon]);
  }
  return pts;
}

/** Polygon covering the night side (closed over the dark pole). */
export function nightPolygon(date: Date, step = 2): [number, number][] {
  const sun = subsolarPoint(date);
  const line = terminatorLine(date, step);
  const darkPole = sun.lat > 0 ? -90 : 90;
  return [...line, [darkPole, 180], [darkPole, -180]];
}

/** Sun elevation (degrees) at a point — positive in daylight. */
export function sunElevation(lat: number, lon: number, date: Date) {
  const s = subsolarPoint(date);
  const cos =
    Math.sin(lat * RAD) * Math.sin(s.lat * RAD) + Math.cos(lat * RAD) * Math.cos(s.lat * RAD) * Math.cos((lon - s.lon) * RAD);
  return Math.asin(Math.max(-1, Math.min(1, cos))) / RAD;
}
