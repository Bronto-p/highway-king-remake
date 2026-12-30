const paths = {
  flash:
    '<path d="M10 6h2a6 6 0 0 1 0 12h-2c1.6-4 1.6-8 0-12zM2 8l4.5-1.2M2 12h4.5M2 16l4.5 1.2"/><path d="m16 2-3 4h3l-2 3" stroke-width="1.6"/>',
  beam: '<path d="M11 5h1.5a7 7 0 0 1 0 14H11c2-4.6 2-9.4 0-14zM2 7h5M2 12h5M2 17h5"/>',
  hazard: '<path d="M12 3 2.5 20h19zM12 9l-4 7.5h8z"/>',
  horn: '<path d="M4 10v4l3 .5L16 19V5L7 9.5zM7 14.5 8.5 20H11l-1-4M19 8.5a5 5 0 0 1 0 7M21.4 6a8.6 8.6 0 0 1 0 12"/>',
  left: '<path fill="currentColor" d="M11 4 3 12l8 8v-5h10V9H11z"/>',
  right: '<path fill="currentColor" d="m13 4 8 8-8 8v-5H3V9h10z"/>',
  pause: '<path stroke-width="3.6" d="M8 5v14m8-14v14"/>',
  camera: '<path d="M4 7h3.5L9 5h6l1.500 2H20v12H4z"/><circle cx="12" cy="13" r="3.6"/>',
  face: '<circle cx="12" cy="12" r="9"/><path d="M8.500 9.500v.5m7-.5v.5M8 14.200c2 3 6 3 8 0"/>',
  more: '<path stroke-width="3.4" d="M5 12h.01M12 12h.01M19 12h.01"/>',
  close: '<path d="m5 5 14 14m0-14L5 19"/>',
  back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  next: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  uturn: '<path d="M7 21V9a5 5 0 0 1 10 0v7m-4-4 4 4.500 4-4.500"/>',
  spin: '<path d="M20 12a8 8 0 1 1-2.600-5.900M20 3v4.500h-4.500"/>',
  fly: '<path d="M12 20V5m-5 5 5-5.500 5 5.500M4 20h3m10 0h3"/>',
  front:
    '<circle cx="6" cy="17.500" r="3.500"/><circle cx="18" cy="11" r="3.500"/><path d="m6 17.500 5-6 7-.5M11 11.500 9 8h4m5 3-2-5"/>',
  rear: '<circle cx="6" cy="11" r="3.500"/><circle cx="18" cy="17.500" r="3.500"/><path d="m6 11 6 .5 6 6m-6-6L10 8h4m4 9.500-1.500-7"/>',
  kick: '<path d="M4 21v-6l5-4 4 4 8-2M9 11V5l4-1"/><circle cx="8.500" cy="3" r="1.500"/><path d="m19 8 2-2m-1 5h2.500"/>',
  drone:
    '<path d="M9 10h6v4H9zM9 10 5.500 7M15 10l3.500-3M9 14l-3.500 3M15 14l3.500 3M2.500 7h6m7 0h6m-19 10h6m7 0h6"/>',
  reset: '<path d="M4 4v5h5M4.500 9a8.500 8.500 0 1 1-1 5"/>',
  layout: '<path d="M4 4h7v7H4zM15 4h5v5h-5zM4 15h5v5H4zM13 13h7v7h-7z"/>',
  key: '<path d="M3 7h18v10H3zM7 10.500h.01M11 10.500h.01M15 10.500h.01M8 14h8"/>',
  settings:
    '<path d="M10 3h4l.65 2.340 1.850 1.100L19 5.800l2 3.440-1.760 1.720v2.080L21 14.760l-2 3.440-2.500-.64-1.850 1.100L14 21h-4l-.65-2.340-1.850-1.100L5 18.200l-2-3.440 1.760-1.720v-2.080L3 9.240 5 5.800l2.500.64 1.850-1.100z"/><circle cx="12" cy="12" r="3.200"/>',
  trophy: '<path d="M7 3h10v7a5 5 0 0 1-10 0zm0 2H3v3q0 4 4 4m10-7h4v3q0 4-4 4m-5 3v5m-5 1h10"/>',
  day: '<rect x="3.500" y="5" width="17" height="15.500" rx="2"/><path d="M3.500 10h17M8 2.500V7m8-4.500V7m-5 6.500h2v4"/>',
  check: '<path d="m4 12.500 5 5L20 6.500"/>',
  lock: '<rect x="5" y="11" width="14" height="9.500" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
}
export type Icon = keyof typeof paths
export const icon = (name: Icon) =>
  `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${paths[name]}</svg>`

// The painted controls: leather and metal, drawn as vectors so that they stay sharp.
export const wheel = `<svg viewBox="0 0 200 200" aria-hidden="true">
  <defs>
    <linearGradient id="rim" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#4a5359"/><stop offset=".5" stop-color="#262c31"/><stop offset="1" stop-color="#121619"/></linearGradient>
    <linearGradient id="spoke" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#e2e7e8"/><stop offset=".5" stop-color="#9ca6aa"/><stop offset="1" stop-color="#5c676c"/></linearGradient>
    <radialGradient id="hub" cx=".4" cy=".3"><stop stop-color="#475157"/><stop offset="1" stop-color="#191e22"/></radialGradient>
  </defs>
  <path fill="url(#spoke)" stroke="#20272b" stroke-width="1.500" d="M18 88 72 86c6-14 50-14 56 0l54 2v17l-50 6-22 30-2 40H92l-2-40-22-30-50-6z"/>
  <path fill="#20272b" opacity=".75" d="M28 93l40-1-2 9-38-2zM172 93l-40-1 2 9 38-2zM95 142h10l-1 36h-8z"/>
  <circle cx="100" cy="100" r="86" fill="none" stroke="#0c0f11" stroke-width="21"/>
  <circle cx="100" cy="100" r="86" fill="none" stroke="url(#rim)" stroke-width="18"/>
  <circle cx="100" cy="100" r="92.500" fill="none" stroke="#ffffff" stroke-opacity=".17" stroke-width="1.500"/>
  <circle cx="100" cy="100" r="78" fill="none" stroke="#e4d2a2" stroke-opacity=".35" stroke-width="1.200" stroke-dasharray="4 3.500"/>
  <circle cx="100" cy="101" r="27" fill="url(#hub)" stroke="#8b969a" stroke-width="2"/>
  <path fill="none" stroke="#e8d5a6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="m87 108 5-16 8 11 8-11 5 16z"/>
  <path d="M95 5.500h10v17H95z" fill="#ecd9a9"/>
</svg>`
export const bars = `<svg viewBox="0 0 200 200" aria-hidden="true">
  <circle cx="100" cy="100" r="94" fill="#122329" fill-opacity=".5" stroke="#ecd9a9" stroke-opacity=".3" stroke-width="2"/>
  <path d="M24 118c22 2 30-22 52-24h48c22 2 30 26 52 24" fill="none" stroke="#11171a" stroke-width="15" stroke-linecap="round"/>
  <path d="M24 118c22 2 30-22 52-24h48c22 2 30 26 52 24" fill="none" stroke="#a4afb3" stroke-width="9" stroke-linecap="round"/>
  <path d="m22 119 27-5M178 119l-27-5" stroke="#22292d" stroke-width="18" stroke-linecap="round"/>
  <path d="m18 107 32-7m132 7-32-7" stroke="#d6dcdd" stroke-width="4" stroke-linecap="round"/>
  <circle cx="100" cy="90" r="19" fill="#1b2226" stroke="#a4afb3" stroke-width="4"/>
  <path d="M100 90 90 80" stroke="#ff7a4a" stroke-width="3.500" stroke-linecap="round"/>
</svg>`
const treads = (n: number, h: number) =>
  Array.from(
    { length: n },
    (_, i) =>
      `<rect x="11" y="${14 + (i * (h - 26)) / n}" width="50" height="${(h - 26) / n - 5}" rx="3" fill="url(#tread)"/>`,
  ).join("")
export const pedal = (tall: boolean) => {
  const h = tall ? 128 : 96
  return `<svg viewBox="0 0 72 ${h}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="plate" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e6ebec"/><stop offset=".45" stop-color="#97a2a6"/><stop offset="1" stop-color="#4a5559"/></linearGradient><linearGradient id="tread" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#3a4448"/><stop offset="1" stop-color="#14191b"/></linearGradient></defs><rect x="2" y="2" width="68" height="${h - 4}" rx="13" fill="url(#plate)" stroke="#12181b" stroke-width="2"/>${treads(tall ? 7 : 5, h)}</svg>`
}
export const emblem = `<svg viewBox="0 0 160 160" aria-hidden="true">
  <circle cx="80" cy="80" r="75" fill="#1f3d43" stroke="#ecd9a9" stroke-width="4"/>
  <clipPath id="round"><circle cx="80" cy="80" r="69"/></clipPath>
  <g clip-path="url(#round)">
    <path fill="#2f5d62" d="M0 0h160v84H0z"/><circle cx="80" cy="66" r="25" fill="#f2b45c"/>
    <path fill="#244a50" d="m0 86 26-24 20 16 22-26 24 28 21-18 47 26v80H0z"/>
    <path fill="#172c31" d="M70 82h20l44 80H26z"/>
    <path fill="#ecd9a9" d="M78.500 88h3l1 8h-5zM77 102h6l1.500 12h-9zM75 121h10l2.500 20h-15z"/>
    <path fill="#e5624a" d="M55 111q1-14 8-15h34q7 1 8 15l5 4v19H50v-19z"/><path fill="#20343a" d="M61 111q1-10 6-10h26q5 0 6 10z"/>
    <path fill="#ffe9b8" d="M53 117h13v7H53zM94 117h13v7H94z"/><path fill="#16262a" d="M53 134h13v8H53zM94 134h13v8H94zM70 118h20v6H70z"/>
  </g></svg>`
