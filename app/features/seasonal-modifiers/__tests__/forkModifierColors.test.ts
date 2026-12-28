// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import ModifierSeasonHeader from '@/features/seasonal-modifiers/ModifierSeasonHeader.vue';
vi.mock('vue-i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}));
const css = readFileSync(`${process.cwd()}/app/assets/css/tailwind.css`, 'utf8');
const theme = css.slice(css.indexOf('@theme static {'), css.indexOf('--font-ui:'));
const token = (name: string) => {
  const hex = new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6});`).exec(theme)?.[1];
  if (!hex) throw new Error(`--color-${name} must be a hex value in the base theme`);
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
};
const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: number[], b: number[]) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
};
/** WCAG AA for normal text. */
const MIN_TEXT_CONTRAST = 4.5;
describe('modifier colours of the Stammtisch theme', () => {
  it('uses the site olive for perks', () => {
    expect(token('perk')).toEqual([0x8a, 0x9a, 0x4a]);
    expect(token('perk-hover')).toEqual([0x69, 0x7a, 0x3a]);
  });
  it.each(['perk', 'drawback'])('keeps %s text readable on its own banner', (side) => {
    const banner = token(`${side}-banner`);
    expect(contrast(token(`${side}-heading`), banner)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(contrast(token(`${side}-points`), banner)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });
  it('keeps the balanced status readable on the perk border shade', () => {
    expect(contrast(token('perk'), token('perk-line'))).toBeGreaterThanOrEqual(3);
  });
});
describe('season header colours', () => {
  const mountHeader = (archive: boolean) =>
    mount(ModifierSeasonHeader, {
      props: { archive, wide: true },
      global: {
        stubs: {
          UIcon: true,
          UButton: {
            props: ['color', 'label'],
            template: '<button :data-color="color">{{ label }}</button>',
          },
        },
      },
    });
  it.each([
    { archive: false, tone: 'success', label: 'page.seasonal_modifiers.season' },
    { archive: true, tone: 'warning', label: 'page.seasonal_modifiers.archive' },
  ])('shows $tone and never the info blue when archive is $archive', ({ archive, tone, label }) => {
    const wrapper = mountHeader(archive);
    const classes = wrapper.get('header').classes().join(' ');
    expect(classes).toContain(`from-${tone}-500/20`);
    expect(classes).not.toContain('info');
    const active = wrapper.findAll('button').find((button) => button.text() === label);
    expect(active?.attributes('data-color')).toBe(tone);
  });
});
