const paths = {
  settings:
    '<path d="M10 3h4l.65 2.34 1.85 1.1L19 5.8l2 3.44-1.76 1.72v2.08L21 14.76l-2 3.44-2.5-.64-1.85 1.1L14 21h-4l-.65-2.34-1.85-1.1L5 18.2l-2-3.44 1.76-1.72v-2.08L3 9.24 5 5.8l2.5.64 1.85-1.1z"/><circle cx="12" cy="12" r="3.3"/>',
  pause: '<path stroke-width="4" d="M8 5v14m8-14v14"/>',
  play: '<path fill="currentColor" d="M6 4l13 8-13 8z"/>',
  sun: '<circle cx="12" cy="12" r="5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  rain: '<path d="M6 15a4 4 0 0 1-1-7.9A6 6 0 0 1 16.6 8 3.5 3.5 0 1 1 18 15H6zm2 3-1 3m6-3-1 3m6-3-1 3"/>',
  camera: '<path d="M2 8h4l2-3h8l2 3h4v12H2z"/><circle cx="12" cy="13" r="4"/>',
  next: '<path d="m6 5 7 7-7 7m9-14 7 7-7 7" stroke-width="3.2" stroke-linecap="square"/>',
  left: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  right: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  close: '<path d="M5 5l14 14m0-14L5 19"/>',
  restart: '<path d="M3 4v6h6M3 10a9 9 0 1 1 1.7 7"/>',
  home: '<path d="M3 10l9-7 9 7v11h-6v-7H9v7H3z"/>',
  flag: '<path d="M5 22V3m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0"/>',
  sound: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6"/>',
  bolt: '<path fill="currentColor" d="M14 2 4 14h7l-1 8 10-12h-7z"/>',
  car: '<path d="M3 16v4h3v-3h12v3h3v-4M3 16v-5l3-6h12l3 6v5H3zm0-6h18M6 13h2m8 0h2"/>',
  trophy: '<path d="M7 3h10v7a5 5 0 0 1-10 0zm0 2H3v3q0 4 4 4m10-7h4v3q0 4-4 4m-5 3v5m-5 1h10"/>',
  swap: '<path d="M3 7h17l-4-4M21 17H4l4 4"/>',
  pin: '<path d="M4 10a8 8 0 0 1 16 0c0 5-8 12-8 12S4 15 4 10z"/><circle cx="12" cy="10" r="3"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
}
export type Icon = keyof typeof paths
export const icon = (name: Icon) =>
  '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">' +
  paths[name] +
  "</svg>"
export const iconButton = (id: string, name: Icon, label: string) =>
  '<button class="round" type="button" data-action="' +
  id +
  '" aria-label="' +
  label +
  '" title="' +
  label +
  '">' +
  icon(name) +
  "</button>"
export const wheel = `<svg viewBox="0 0 144 144" aria-hidden="true">
  <defs><linearGradient id="alloy" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#ffffff"/><stop offset=".42" stop-color="#b7c9d4"/><stop offset="1" stop-color="#465968"/></linearGradient></defs>
  <circle cx="72" cy="72" r="63.5" fill="#09192a26" stroke="#efffff8a" stroke-width="15"/>
  <circle cx="72" cy="72" r="63.5" fill="none" stroke="#14232edf" stroke-width="12"/>
  <path d="M9 65 52 58Q72 49 92 58L135 65 132 80 96 81 81 133H63L48 81 12 80Z" fill="url(#alloy)" stroke="#152432" stroke-width="2"/>
  <path d="M21 68 58 66 53 75 21 74ZM123 68 86 66 91 75 123 74ZM66 91 78 91 73 127H71Z" fill="#203445"/>
  <circle cx="72" cy="72" r="24" fill="#0c1823" stroke="#dae5e7"/>
  <path d="M60 77 67 65H73L66 77ZM70 77 77 65H83L76 77Z" fill="#dbff55"/>
  <path d="M67 8H77" stroke="#deff47" stroke-width="13"/>
</svg>`
