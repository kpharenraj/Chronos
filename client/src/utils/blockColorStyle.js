const fallbackColor = '#64748B';
const lightBorder = '#E2E8F0';
const darkBorder = '#334155';

function normalizeHex(color) {
  if (typeof color !== 'string') return null;
  const match = /^#([\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.exec(color.trim());
  if (!match) return null;
  const hex = match[1].length === 3 || match[1].length === 4
    ? [...match[1]].map((digit) => `${digit}${digit}`).join('')
    : match[1];
  return `#${hex.toUpperCase()}`;
}

function getLuminance(color, mode = 'light') {
  const normalized = normalizeHex(color);
  if (!normalized) return 0.18;
  let channels = [1, 3, 5].map((index) => (
    parseInt(normalized.slice(index, index + 2), 16) / 255
  ));
  if (normalized.length === 9) {
    const alpha = parseInt(normalized.slice(7, 9), 16) / 255;
    const surface = mode === 'dark' ? [20, 20, 24] : [255, 255, 255];
    channels = channels.map((channel, index) => (
      channel * alpha + (surface[index] / 255) * (1 - alpha)
    ));
  }
  const linear = channels.map((channel) => (
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  ));
  return (0.2126 * linear[0]) + (0.7152 * linear[1]) + (0.0722 * linear[2]);
}

function contrastRatio(left, right, mode) {
  const first = getLuminance(left, mode);
  const second = getLuminance(right, mode);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export function getBlockColorStyle(color, theme) {
  const background = normalizeHex(color) || fallbackColor;
  const mode = typeof theme === 'string' ? theme : theme?.palette?.mode;
  const luminance = getLuminance(background, mode);
  const darkText = '#111111';
  const lightText = '#FFFFFF';
  const text = contrastRatio(background, darkText, mode)
    >= contrastRatio(background, lightText, mode)
    ? darkText
    : lightText;
  const isWhite = luminance > 0.98;
  const isBlack = luminance < 0.01;
  const border = isWhite && mode === 'light'
    ? '#64748B'
    : isBlack && mode === 'dark'
      ? '#D1D5DB'
      : luminance > 0.18
        ? darkBorder
        : lightBorder;

  return { background, border, text };
}
