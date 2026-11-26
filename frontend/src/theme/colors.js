// Design tokens as CSS variables, applied to :root at runtime so Tailwind classes
// (e.g. bg-gold, text-ink, bg-surface) stay theme-aware without a `dark:` class on every element.
export const lightPalette = {
  gold: '201 155 71',
  'gold-dark': '156 112 42',
  silver: '148 158 168',
  ink: '23 23 28',
  'ink-soft': '90 95 105',
  surface: '255 255 255',
  'surface-alt': '247 245 240',
  border: '226 221 212',
  success: '34 150 94',
  danger: '206 60 60',
  warning: '191 135 31',
  info: '47 110 183',
};

export const darkPalette = {
  gold: '214 175 102',
  'gold-dark': '184 140 70',
  silver: '170 178 188',
  ink: '237 237 240',
  'ink-soft': '170 173 182',
  surface: '30 29 34',
  'surface-alt': '23 22 26',
  border: '58 56 64',
  success: '85 196 140',
  danger: '232 103 103',
  warning: '224 171 72',
  info: '104 160 224',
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
