import { liveModifierIds, type ModifierSlug } from '@/features/seasonal-modifiers/modifierIds';
import type { SeasonalPerk } from '@/types/tarkov';
/**
 * Fork-only: German Season 2 modifier texts the game itself still ships in English (its German
 * locale repeats the English line, usually behind a bullet). FORK.md 3.22.
 *
 * Each pair is [English source, German text]. A pair applies only while the served text still is
 * that English source, so an official translation or a changed value always wins over ours.
 */
type Pair = readonly [source: string, german: string];
interface GermanText {
  name?: Pair;
  description?: Pair;
}
const texts: Partial<Record<ModifierSlug, GermanText>> = {
  exhaustion: {
    description: [
      'Arm and leg stamina is reduced by 20 points',
      'Du verlierst 20 Ausdauerpunkte in Armen und Beinen',
    ],
  },
  incompetent: {
    description: [
      'Skill progression speed is decreased by 100%',
      'Der Erfahrungsgewinn für Fertigkeiten wird um 100 % verringert',
    ],
  },
  broken_secure_container: {
    description: [
      'Secure container can only be filled with cash, keys, dogtags, stimulants, special equipment, certain containers, and Battle Pass documents',
      'Der Sicherheitscontainer nimmt nur Bargeld, Schlüssel, Erkennungsmarken, Stimulatoren, Spezialausrüstung, bestimmte Behälter und Battle-Pass-Dokumente auf',
    ],
  },
  safecracker: {
    description: [
      'Mechanical keys and keycards have a 40% chance not to lose durability when used',
      'Mechanische Schlüssel und Schlüsselkarten verlieren beim Benutzen mit einer Wahrscheinlichkeit von 40 % keine Haltbarkeit',
    ],
  },
  the_tarkov_shooter: {
    description: [
      'Start with the Bolt-action Rifles skill at level 51',
      'Beginne mit der Fertigkeit Repetiergewehre auf Stufe 51',
    ],
  },
  average: {
    description: [
      'All character skills are set to level 30 but cannot be leveled further',
      'Alle Charakterfertigkeiten beginnen auf Stufe 30 und können nicht weiter verbessert werden',
    ],
  },
  // A Latin motto in every language; the pair only drops the stray bullet.
  lucky: { description: ['Audentes fortuna iuvat!', 'Audentes fortuna iuvat!'] },
  heavyweight: {
    name: ['Heavyweight', 'Schwergewicht'],
    description: [
      'Movement speed is reduced by 5%\nMaximum carry weight is increased by 30 kg (Overweight threshold increased by 5 kg)',
      'Die Bewegungsgeschwindigkeit wird um 5 % verringert\nDas maximale Tragegewicht steigt um 30 kg (die Grenze für Übergewicht um 5 kg)',
    ],
  },
  coagulopathy: {
    name: ['Coagulopathy', 'Koagulopathie'],
    description: [
      'Any bleeding immediately becomes a Heavy Bleeding',
      'Jede Blutung wird sofort zu einer schweren Blutung',
    ],
  },
  three_fingered: {
    name: ['Three-Fingered', 'Dreifingrig'],
    description: [
      '15% chance of dropping a magazine when reloading',
      'Beim Nachladen fällt mit einer Wahrscheinlichkeit von 15 % ein Magazin zu Boden',
    ],
  },
  tap_rack_roll: {
    description: [
      'Start with the Troubleshooting skill at level 40\nMalfunction clearing no longer requires inspection',
      'Beginne mit der Fertigkeit Fehlerbehebung auf Stufe 40\nDu behebst Waffenstörungen, ohne sie vorher zu untersuchen',
    ],
  },
  shaky_aim: {
    name: ['Shaky Aim', 'Zittriges Zielen'],
    description: [
      'Aiming for more than 3 seconds causes hand tremors, pain, and tunnel vision',
      'Zielst du länger als 3 Sekunden, treten Händezittern, Schmerzen und Tunnelblick auf',
    ],
  },
  friends_extract: {
    name: ["Friend's Extract", 'Ausgang eines Freundes'],
    description: [
      'One additional Scav extract is available in every PMC raid (If the location has them)',
      'In jedem PMC-Raid ist ein zusätzlicher Scav-Ausgang verfügbar (sofern die Karte welche hat)',
    ],
  },
  supply_shortage: {
    name: ['Supply Shortage', 'Versorgungsmangel'],
    description: [
      'Tarkov is experiencing shortages of food, medical supplies, large backpacks, and explosives',
      'In Tarkov sind Nahrung, medizinische Vorräte, große Rucksäcke und Sprengstoffe knapp',
    ],
  },
  untar_control: {
    description: [
      "UN troops appear throughout Tarkov. They're hostile toward all Scavs and PMCs who break the new rules\nUN troops control various areas across locations",
      'In ganz Tarkov tauchen UN-Truppen auf. Sie sind allen Scavs sowie PMCs feindlich gesinnt, die gegen die neuen Regeln verstoßen\nUN-Truppen kontrollieren verschiedene Gebiete auf den Karten',
    ],
  },
  peace_market: {
    name: ['Peace Market', 'Friedensmarkt'],
    description: [
      'Flea Market becomes available to all players after completing a new global task\nMinimal restrictions on listing items',
      'Der Flohmarkt wird für alle Spieler verfügbar, sobald eine neue globale Aufgabe abgeschlossen ist\nNur wenige Einschränkungen beim Einstellen von Angeboten',
    ],
  },
  tough_times: {
    name: ['Tough Times', 'Harte Zeiten'],
    description: [
      'Access to extracts is limited\nAt the start of the season, the Player Scav respawn timer is significantly increased',
      'Der Zugang zu Ausgängen ist eingeschränkt\nZu Beginn der Season ist die Wartezeit für den Spieler-Scav deutlich länger',
    ],
  },
  smart_pmcs: {
    name: ['Smart PMCs', 'Kluge PMCs'],
    description: [
      'Skill progression speed is increased by 25%',
      'Der Erfahrungsgewinn für Fertigkeiten wird um 25 % erhöht',
    ],
  },
  extrovert: {
    name: ['Extrovert', 'Extrovertiert'],
    description: [
      'Skill progression speed is decreased by 30% when playing solo in raids',
      'Der Erfahrungsgewinn für Fertigkeiten wird um 30 % verringert, wenn du allein in Raids gehst',
    ],
  },
  introvert: {
    name: ['Introvert', 'Introvertiert'],
    description: [
      'Skill progression speed is increased by 30% when playing solo in raids',
      'Der Erfahrungsgewinn für Fertigkeiten wird um 30 % erhöht, wenn du allein in Raids gehst',
    ],
  },
  schizo: {
    description: [
      'Your character occasionally hears phantom sounds',
      'Dein Charakter hört gelegentlich Geräusche, die nicht da sind',
    ],
  },
  loose_tongue: {
    name: ['Loose Tongue', 'Lose Zunge'],
    description: [
      'Your character occasionally does a voice line after performing any action',
      'Dein Charakter sagt gelegentlich etwas, nachdem er eine Aktion ausgeführt hat',
    ],
  },
  cold_blooded: {
    name: ['Cold-Blooded', 'Kaltblütig'],
    description: [
      'Your in-raid body temperature is lower, making you significantly harder to see with thermal optics',
      'Deine Körpertemperatur ist im Raid niedriger, dadurch bist du mit Wärmebildoptiken deutlich schwerer zu erkennen',
    ],
  },
  no_scav_runs: {
    name: ['No Scav Runs', 'Keine Scav-Runs'],
    description: ['Unable to play as a Scav', 'Du kannst nicht als Scav spielen'],
  },
  fast_crafting: {
    name: ['Fast Crafting', 'Schnelle Herstellung'],
    description: [
      "Start with the Crafting skill at level 40\nThis skill's progression speed is increased by 100%",
      'Beginne mit der Fertigkeit Herstellung auf Stufe 40\nDer Erfahrungsgewinn für diese Fertigkeit wird um 100 % erhöht',
    ],
  },
  kleptomaniac: {
    name: ['Kleptomaniac', 'Kleptomanie'],
    description: [
      "Start with the Search skill at level 40\nThis skill's progression speed is increased by 100%",
      'Beginne mit der Fertigkeit Durchsuchen auf Stufe 40\nDer Erfahrungsgewinn für diese Fertigkeit wird um 100 % erhöht',
    ],
  },
  lockpicker: {
    name: ['Lockpicker', 'Schlossknacker'],
    description: [
      'Unlock the ability to pick padlocks on doors and containers using a multitool',
      'Du kannst Vorhängeschlösser an Türen und Behältern mit einem Multifunktionswerkzeug knacken',
    ],
  },
  peacekeepers_insurance: {
    name: ["Peacekeeper's Insurance", 'Peacekeepers Versicherung'],
    description: [
      'Peacekeeper provides gear insurance service for Euros',
      'Peacekeeper versichert deine Ausrüstung gegen Euro',
    ],
  },
  no_repairs: {
    name: ['No Repairs', 'Keine Reparaturen'],
    description: [
      'Items cannot be repaired through traders',
      'Gegenstände können nicht bei Händlern repariert werden',
    ],
  },
  no_love_from_fence: {
    name: ['No Love from Fence', 'Keine Liebe von Fence'],
    description: [
      'Start with Fence reputation at -7.0',
      'Beginne mit einem Ansehen von -7,0 bei Fence',
    ],
  },
  advanced_hideout: {
    name: ['Advanced Hideout', 'Ausgebautes Versteck'],
    description: [
      'Start with pre-built Hideout zones: Bitcoin Farm, Gym, Scav Case, and more',
      'Beginne mit bereits gebauten Zonen im Versteck: Bitcoin-Farm, Fitnessstudio, Scav-Kiste und mehr',
    ],
  },
  refs_builders: {
    name: ["Ref's Builders", 'Refs Bautrupp'],
    description: [
      'All Hideout modules can only be built with GP coins and Lega Medals (except the Stash, which keeps its standard requirements)',
      'Alle Module im Versteck lassen sich nur mit GP-Münzen und Lega-Medaillen bauen (außer dem Lager, das seine normalen Anforderungen behält)',
    ],
  },
  deadline: {
    description: [
      'You must reach any ending within 30 days. Failure to meet the deadline results in a wipe for the seasonal character',
      'Du musst innerhalb von 30 Tagen ein beliebiges Ende erreichen. Schaffst du das nicht, wird dein Season-Charakter zurückgesetzt',
    ],
  },
  zero_to_hero: {
    name: ['Zero to Hero', 'Vom Niemand zum Helden'],
    description: [
      'Start with a completely empty character, no bonus items',
      'Beginne mit einem völlig leeren Charakter, ohne Bonusgegenstände',
    ],
  },
  enhanced_secure_container: {
    name: ['Enhanced Secure Container', 'Verbesserter Sicherheitscontainer'],
    description: [
      'Start with Secure Container Epsilon X with the ability to retain the FiR status of items inside even after death',
      'Beginne mit dem Sicherheitscontainer Epsilon X. Gegenstände darin behalten auch nach dem Tod den Status „In einem Raid gefunden“',
    ],
  },
};
const textsById = new Map(
  Object.entries(texts).map(
    ([slug, text]) => [liveModifierIds[slug as ModifierSlug], text] as const
  )
);
const withoutBullets = (text: string) => text.replace(/^\s*•\s*/gm, '').trim();
const translate = (served: string, pair: Pair | undefined) =>
  pair && withoutBullets(served) === pair[0] ? pair[1] : served;
/** Fill the gaps in the game's German modifier texts. Other languages pass through unchanged. */
export function withGermanModifierTexts(
  perks: readonly SeasonalPerk[],
  language: string
): SeasonalPerk[] {
  if (language !== 'de') return [...perks];
  return perks.map((perk) => {
    const text = textsById.get(perk.id as (typeof liveModifierIds)[ModifierSlug]);
    return {
      ...perk,
      name: translate(perk.name, text?.name),
      description: translate(perk.description, text?.description),
    };
  });
}
