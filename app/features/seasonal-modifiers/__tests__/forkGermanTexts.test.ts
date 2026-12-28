// @vitest-environment node
import { describe, expect, it } from 'vitest';
import served from '@/features/seasonal-modifiers/__tests__/fixtures/servedModifierTexts.json';
import { withGermanModifierTexts } from '@/features/seasonal-modifiers/forkGermanTexts';
import { liveModifierIds } from '@/features/seasonal-modifiers/modifierIds';
import { seasonTwoModifiers } from '@/features/seasonal-modifiers/seasonTwo';
import type { SeasonalPerk } from '@/types/tarkov';
// The texts json.tarkov.dev served for Season 2 on 2026-12-28.
const perks = (language: 'en' | 'de'): SeasonalPerk[] =>
  served.map(({ id, name, description }) => ({
    id,
    type: 'personal',
    name: name[language],
    description: description[language],
    points: 1,
    effects: [],
  }));
const byId = (list: readonly SeasonalPerk[], id: string) => list.find((perk) => perk.id === id)!;
// Proper names and mottos that read the same in German.
const SAME_NAME = new Set([
  'UNTAR Control',
  'Tap, Rack, Roll',
  'Schizo',
  'Deadline',
  'Dr. Jekyll',
  'Sprinter',
]);
const numbers = (text: string) =>
  (text.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(',', '.'));
const german = withGermanModifierTexts(perks('de'), 'de');
describe('German Season 2 modifier texts', () => {
  it('leaves no English line in the served German catalog', () => {
    expect(german).toHaveLength(62);
    const english = new Map(perks('en').map((perk) => [perk.id, perk]));
    for (const perk of german) {
      const source = english.get(perk.id)!;
      if (!SAME_NAME.has(perk.name)) expect(perk.name).not.toBe(source.name);
      expect(perk.description).not.toContain('•');
      if (perk.id !== liveModifierIds.lucky) expect(perk.description).not.toBe(source.description);
    }
  });
  it('keeps every number and line of the text it replaces', () => {
    const before = perks('de');
    const replaced = german.filter(
      (perk) => perk.description !== byId(before, perk.id).description
    );
    expect(replaced).toHaveLength(35);
    for (const perk of replaced) {
      const source = byId(before, perk.id).description;
      expect(numbers(perk.description), perk.name).toEqual(numbers(source));
      expect(perk.description.split('\n')).toHaveLength(source.split('\n').length);
    }
  });
  it('keeps the texts the game already translates', () => {
    const { hemophilia, hercules } = liveModifierIds;
    for (const id of [hemophilia, hercules]) {
      expect(byId(german, id)).toEqual(byId(perks('de'), id));
    }
  });
  it('shows the served text once a value changes or an official translation arrives', () => {
    const id = liveModifierIds.three_fingered;
    const official = { name: 'Drei Finger', description: '• 20% chance of dropping a magazine' };
    const changed = perks('de').map((perk) => (perk.id === id ? { ...perk, ...official } : perk));
    expect(byId(withGermanModifierTexts(changed, 'de'), id)).toMatchObject(official);
  });
  it.each(['en', 'fr', ''])('does not touch the catalog for language "%s"', (language) => {
    expect(withGermanModifierTexts(perks('en'), language)).toEqual(perks('en'));
  });
  it('passes unknown modifiers and an empty catalog through', () => {
    const unknown = { ...perks('en')[0]!, id: 'f'.repeat(24) };
    expect(withGermanModifierTexts([unknown], 'de')).toEqual([unknown]);
    expect(withGermanModifierTexts([], 'de')).toEqual([]);
  });
  it('still highlights the values in the planner', () => {
    const cards = seasonTwoModifiers(german, 'de');
    const effect = (id: string) => cards.find((card) => card.id === id)!.effect;
    expect(effect(liveModifierIds.safecracker)).toContain('**40 %**');
    expect(effect(liveModifierIds.average)).toContain('**Stufe 30**');
    expect(effect(liveModifierIds.coagulopathy)).toContain('**schweren Blutung**');
    expect(effect(liveModifierIds.no_love_from_fence)).toContain('**-7,0**');
  });
});
