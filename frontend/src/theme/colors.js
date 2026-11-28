// Design tokens as CSS variables, applied to :root at runtime so Tailwind classes
// (e.g. bg-gold, text-ink, bg-surface) stay theme-aware without a `dark:` class on every element.
// Primary brand color set to Dark Royal Navy Blue matching the SLJ showroom card.
export const lightPalette = {
  gold: '24 54 102',        // #183666 Primary Dark Blue (buttons, active tabs, highlights)
  'gold-dark': '15 35 66',  // #0F2342 Deeper Navy hover & high-contrast accent text
  'gold-light': '235 241 250', // #EBF1FA Soft cool blue tint
  silver: '122 136 156',
  ink: '20 26 38',
  'ink-soft': '90 102 122',
  surface: '255 255 255',
  'surface-alt': '243 246 251',
  border: '216 225 238',
  success: '22 148 88',
  danger: '204 54 62',
  warning: '196 130 24',
  info: '29 78 216',
};

export const darkPalette = {
  gold: '78 134 218',       // #4E86DA Dark-mode primary blue
  'gold-dark': '126 172 242',
  'gold-light': '24 39 66',
  silver: '158 170 188',
  ink: '238 242 248',
  'ink-soft': '156 168 186',
  surface: '20 27 41',
  'surface-alt': '13 18 29',
  border: '40 53 78',
  success: '76 196 136',
  danger: '236 98 104',
  warning: '232 172 68',
  info: '96 165 250',
};

export function applyTheme(mode) {
  const palette = mode === 'dark' ? darkPalette : lightPalette;
  const root = document.documentElement;
  Object.entries(palette).forEach(([key, value]) => {
    root.style.setProperty(`--color-${key}`, value);
  });
  root.setAttribute('data-theme', mode);
}

export function tailwindColorConfig() {
  const names = Object.keys(lightPalette);
  const out = {};
  for (const name of names) {
    out[name] = `rgb(var(--color-${name}) / <alpha-value>)`;
  }
  return out;
}
