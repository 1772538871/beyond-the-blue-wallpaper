// Sky clock: real solar & lunar positions from local time + latitude/longitude,
// converted into blend weights for the four periods of the day.
// Sun: NOAA low-precision formulas (~0.01 deg). Moon: Schlyter low-precision (~1 deg).

const RAD = Math.PI / 180
const DEG = 180 / Math.PI
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const mod = (x, m) => ((x % m) + m) % m

export const DEFAULT_LATITUDE = 31.23
export const DEFAULT_LONGITUDE = 121.47

const J2000 = 2451545.0
const daysSince = date => date.getTime() / 86400000 + 2440587.5 - J2000

function gmstHours(d) {
  return mod(18.697374558 + 24.06570982441908 * d, 24)
}

function localFrame(ra, dec, d, latitude, longitude) {
  const lst = gmstHours(d) * 15 + longitude
  const H = lst * RAD - ra
  const phi = latitude * RAD
  const sinAlt = Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)
  const elevation = Math.asin(clamp(sinAlt, -1, 1))
  const east = -Math.cos(dec) * Math.sin(H)
  const north = Math.sin(dec) * Math.cos(phi) - Math.cos(dec) * Math.sin(phi) * Math.cos(H)
  return { elevation: elevation * DEG, azimuth: mod(Math.atan2(east, north) * DEG, 360) }
}

export function sunPosition(date, latitude, longitude) {
  const d = daysSince(date)
  const L = mod(280.460 + 0.9856474 * d, 360)
  const g = mod(357.528 + 0.9856003 * d, 360) * RAD
  const lambda = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD
  const eps = (23.439 - 0.0000004 * d) * RAD
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda))
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda))
  const frame = localFrame(ra, dec, d, latitude, longitude)
  return { ...frame, longitude: lambda * DEG }
}

export function moonPosition(date, latitude, longitude, sunLongitude) {
  const d = daysSince(date)
  const N = (125.1228 - 0.0529538083 * d) * RAD
  const i = 5.1454 * RAD
  const w = (318.0634 + 0.1643573223 * d) * RAD
  const a = 60.2666
  const e = 0.054900
  const M = (115.3654 + 13.0649929509 * d) * RAD

  // Kepler's equation
  let E = M + e * Math.sin(M) * (1 + e * Math.cos(M))
  for (let k = 0; k < 3; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E))
  const xv = a * (Math.cos(E) - e)
  const yv = a * Math.sqrt(1 - e * e) * Math.sin(E)
  const v = Math.atan2(yv, xv)
  const r = Math.hypot(xv, yv)

  const xe = r * (Math.cos(N) * Math.cos(v + w) - Math.sin(N) * Math.sin(v + w) * Math.cos(i))
  const ye = r * (Math.sin(N) * Math.cos(v + w) + Math.cos(N) * Math.sin(v + w) * Math.cos(i))
  const ze = r * Math.sin(v + w) * Math.sin(i)

  let lon = Math.atan2(ye, xe) * DEG
  let lat = Math.atan2(ze, Math.hypot(xe, ye)) * DEG

  // Main perturbations (Schlyter)
  const Ms = 356.0470 + 0.9856002585 * d
  const ws = 282.9404 + 4.70935e-5 * d
  const Ls = ws + Ms
  const Lm = N * DEG + w * DEG + M * DEG
  const D = Lm - Ls
  const F = Lm - N * DEG
  const Md = M * DEG
  const s = x => Math.sin(x * RAD)
  lon += -1.274 * s(Md - 2 * D) + 0.658 * s(2 * D) - 0.186 * s(Ms) - 0.059 * s(2 * Md - 2 * D)
       - 0.057 * s(Md - 2 * D + Ms) + 0.053 * s(Md + 2 * D) + 0.046 * s(2 * D - Ms)
       + 0.041 * s(Md - Ms) - 0.035 * s(D) - 0.031 * s(Md + Ms) - 0.015 * s(2 * F - 2 * D)
       + 0.011 * s(Md - 4 * D)
  lat += -0.173 * s(F - 2 * D) - 0.055 * s(Md - F - 2 * D) - 0.046 * s(Md + F - 2 * D)
       + 0.033 * s(F + 2 * D) + 0.017 * s(2 * Md + F)

  const obl = 23.4393 * RAD
  const l = lon * RAD, b = lat * RAD
  const xeq = Math.cos(b) * Math.cos(l)
  const yeq = Math.cos(b) * Math.sin(l) * Math.cos(obl) - Math.sin(b) * Math.sin(obl)
  const zeq = Math.cos(b) * Math.sin(l) * Math.sin(obl) + Math.sin(b) * Math.cos(obl)
  const ra = Math.atan2(yeq, xeq)
  const dec = Math.asin(clamp(zeq, -1, 1))
  const frame = localFrame(ra, dec, d, latitude, longitude)

  // illuminated fraction from elongation with the sun
  const cosElong = clamp(Math.cos(b) * Math.cos((lon - sunLongitude) * RAD), -1, 1)
  const elong = Math.acos(cosElong)
  const phase = (1 - Math.cos(elong)) / 2

  return { ...frame, phase }
}

// Weights for the four periods from the sun's elevation (degrees).
export function phaseWeights(elevation, rising) {
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
  const day = ss(2, 10, elevation)
  const night = 1 - ss(-8, -2, elevation)
  const twilight = clamp(1 - day - night, 0, 1)
  return { day, twilight, night, dawn: rising ? twilight : 0 }
}

// Representative local hour for a period on this date (uses the real sun path).
export function periodHour(date, latitude, longitude, period) {
  const base = new Date(date); base.setHours(0, 0, 0, 0)
  const samples = []
  for (let m = 0; m <= 1440; m += 10) {
    const t = new Date(base.getTime() + m * 60000)
    const sun = sunPosition(t, latitude, longitude)
    const moon = moonPosition(t, latitude, longitude, sun.longitude)
    samples.push({ h: m / 60, e: sun.elevation, me: moon.elevation })
  }
  if (period === 'day') return samples.reduce((a, b) => (b.e > a.e ? b : a)).h
  if (period === 'night') {
    // Deep enough for night, with the real moon as high as possible so its
    // phase is taken from a meaningful moment. The key light itself uses the
    // composition moon in main.js, so a preset night always has a moon.
    const dark = samples.filter(s => s.e < -8)
    if (dark.length) return dark.reduce((a, b) => (b.me > a.me ? b : a)).h
    return samples.reduce((a, b) => (b.e < a.e ? b : a)).h
  }
  // Dawn is the sunrise moment (civil twilight, sun at the horizon); dusk
  // keeps the sun just above the horizon for the warm low-sun look.
  const threshold = period === 'dawn' ? 0 : 2
  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1], cur = samples[i]
    if (period === 'dawn' && prev.e < threshold && cur.e >= threshold) return cur.h
    if (period === 'dusk' && prev.e > threshold && cur.e <= threshold) return cur.h
  }
  return period === 'dawn' ? 6 : 18
}

export function skyState(date, latitude = DEFAULT_LATITUDE, longitude = DEFAULT_LONGITUDE) {
  const sun = sunPosition(date, latitude, longitude)
  const moon = moonPosition(date, latitude, longitude, sun.longitude)
  const later = sunPosition(new Date(date.getTime() + 5 * 60000), latitude, longitude)
  const rising = later.elevation > sun.elevation
  const weights = phaseWeights(sun.elevation, rising)
  return { sun, moon, ...weights, rising }
}
