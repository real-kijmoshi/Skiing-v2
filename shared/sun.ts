const rad = Math.PI / 180

/** Where the sun stands, in degrees: azimuth clockwise from north, elevation above the horizon. Good to about half a degree. */
export function sunAt(t: number, lat: number, lon: number): [azimuth: number, elevation: number] {
  const d = t / 86_400_000 - 10_957.5 // days since noon on 1 January 2000
  const mean = (357.529 + 0.98560028 * d) * rad
  const along = (280.459 + 0.98564736 * d + 1.915 * Math.sin(mean) + 0.02 * Math.sin(2 * mean)) * rad
  const tilt = 23.439 * rad
  const up = Math.asin(Math.sin(tilt) * Math.sin(along)), right = Math.atan2(Math.cos(tilt) * Math.sin(along), Math.cos(along))
  const hour = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * rad - right, p = lat * rad
  const elevation = Math.asin(Math.sin(p) * Math.sin(up) + Math.cos(p) * Math.cos(up) * Math.cos(hour))
  const azimuth = Math.atan2(-Math.sin(hour) * Math.cos(up), Math.cos(p) * Math.sin(up) - Math.sin(p) * Math.cos(up) * Math.cos(hour))
  return [(azimuth / rad + 360) % 360, elevation / rad]
}
