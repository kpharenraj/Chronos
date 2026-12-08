export const BLOCK_COLOR_SWATCHES = Object.freeze([
  Object.freeze({ label: 'Dark Blue', value: '#1E40AF' }),
  Object.freeze({ label: 'Green', value: '#16A34A' }),
  Object.freeze({ label: 'Red', value: '#DC2626' }),
  Object.freeze({ label: 'Dark Purple', value: '#5B21B6' }),
  Object.freeze({ label: 'Cyan', value: '#06B6D4' }),
  Object.freeze({ label: 'Bright Pink', value: '#EC4899' }),
  Object.freeze({ label: 'White', value: '#FFFFFF' }),
  Object.freeze({ label: 'Black', value: '#111111' })
]);

export const BLOCK_COLOR_VALUES = Object.freeze(
  BLOCK_COLOR_SWATCHES.map(({ value }) => value)
);

export const CATEGORY_BLOCK_COLORS = Object.freeze({
  Routine: '#16A34A',
  College: '#1E40AF',
  Fitness: '#DC2626',
  Study: '#5B21B6',
  Leisure: '#EC4899'
});
