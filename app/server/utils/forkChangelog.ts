import type { ChangelogItem } from '@/types/changelog';
/**
 * Fork-only: our own changelog entries, shown on /changelog on top of upstream's GitHub releases.
 * Upstream never touches this file, so entries survive upstream syncs. Add new entries at the
 * top, newest first. Plain language for players, no internals. Bullets that start with an
 * English or German verb (Added/Hinzugefügt, Updated/Aktualisiert, Improved/Verbessert,
 * Fixed/Behoben) get the matching badge; all others show the neutral "Changed" badge.
 */
export type ForkChangelogLocale = 'de' | 'en';
interface ForkChangelogEntry {
  date: string;
  label: Record<ForkChangelogLocale, string>;
  bullets: Record<ForkChangelogLocale, readonly string[]>;
}
export const FORK_CHANGELOG_ENTRIES: readonly ForkChangelogEntry[] = [
  {
    date: '2026-12-28',
    label: {
      de: 'Kartenempfehlung und neue Modifikatoren',
      en: 'Map recommendations and new modifiers',
    },
    bullets: {
      de: [
        'Hinzugefügt: Eine Kartenempfehlung zeigt dir auf der Startseite, wo du in einem Raid am meisten schaffst, allein oder mit deinem Team',
        'Hinzugefügt: Mehr Ebenen und Orientierungspunkte auf den Karten, zum Beispiel Gefahrenbereiche, verschlossene Türen, Schalter und Straßennamen',
        'Verbessert: Die Karten zeigen mehr Zeitangaben zu Extracts und die Kultistenzeit',
        'Verbessert: The Lab ist jetzt eine einzige Karte, auch mit ausgeschaltetem Licht',
        'Verbessert: Bei den benötigten Gegenständen auf der Karte siehst du, wer im Team was braucht',
        'Aktualisiert: Die Saison-Modifikatoren sind neu gestaltet und zeigen die aktuellen Werte von Season 2. Season 1 kannst du dort nachschlagen. Deine gespeicherte Auswahl bleibt erhalten',
        'Hinzugefügt: Namen und Beschreibungen der Modifikatoren, die im Spiel noch englisch sind, stehen hier auf Deutsch',
        'Hinzugefügt: Ein Countdown zeigt, wann Season 2 endet',
        'Verbessert: Die Loyalitätsstufen in den Händleraufgaben lassen sich einklappen',
        'Behoben: Änderungen, die du während des Ladens machst, gehen nicht mehr verloren',
      ],
      en: [
        'Added: a map recommendation on the start page shows where you can get the most done in one raid, solo or with your team',
        'Added: more map layers and landmarks, for example dangerous areas, locked doors, switches and street names',
        'Improved: the maps show more extract times and the cultist hours',
        'Improved: The Lab is now a single map, including the version with the lights off',
        'Improved: the required items on the map show who in your team needs what',
        'Updated: the season modifiers have a new design and show the current Season 2 values. You can look up Season 1 there. Your saved picks are kept',
        'Added: German names and descriptions for the modifiers that are still in English in the German game',
        'Added: a countdown shows when Season 2 ends',
        'Improved: the loyalty levels in the trader tasks can be collapsed',
        'Fixed: changes you make while the tracker is still loading are no longer lost',
      ],
    },
  },
  {
    date: '2026-12-26',
    label: { de: 'Season 2 ist gestartet', en: 'Season 2 has started' },
    bullets: {
      de: [
        'Hinzugefügt: Fortschritt für Season 2 (UNTAR Control). Wechsle dafür in der linken Leiste auf Saison. Du startest dort bei null',
        'Hinzugefügt: EFT-Logs, Live-Sync und Tarkov.dev-Profil funktionieren jetzt auch für Season 2. Übernommen wird nur, was nach dem Season-Start am 26. Dezember passiert ist',
        'Dein Fortschritt in PvP und PvE bleibt unverändert, der aus Season 1 bleibt gespeichert',
      ],
      en: [
        'Added: progress tracking for Season 2 (UNTAR Control). Switch to Seasonal in the left sidebar. It starts from zero',
        'Added: EFT logs, live sync and the Tarkov.dev profile now work for Season 2 too. Only what happened after the season start on December 26 is imported',
        'Your PvP and PvE progress is unchanged, and your Season 1 progress stays saved',
      ],
    },
  },
  {
    date: '2026-12-26',
    label: { de: 'Händler, Munition und Live-Sync', en: 'Traders, ammo and live sync' },
    bullets: {
      de: [
        'Hinzugefügt: Eine Munitionstabelle und eine Panzerplatten-Rangliste in der linken Leiste',
        'Hinzugefügt: Neue Händlerseiten mit Loyalitätsstufen, Ansehen und Freischaltungen',
        'Hinzugefügt: Erfolge zum Abhaken auf deinem Profil',
        'Hinzugefügt: EFT-Live-Sync gleicht deine Aufgaben beim Spielen ab, und Screenshots zeigen deine Position auf der Karte. Beides liest nur Ordner, die du selbst auswählst, direkt in deinem Browser',
        'Hinzugefügt: Winter-Design (abschaltbar) und der Tracker lässt sich als App installieren',
        'Aktualisiert: Season 1 ist vorbei, die Saison-Verfolgung pausiert. Dein Fortschritt bleibt gespeichert',
        'Aktualisiert auf die neueste TarkovTracker-Version',
      ],
      en: [
        'Added: an ammo chart and an armor plate ranking in the left sidebar',
        'Added: new trader pages with loyalty levels, reputation and unlocks',
        'Added: achievements you can check off on your profile',
        'Added: EFT Live Sync updates your tasks while you play, and screenshots show your position on the map. Both only read folders you choose, right in your browser',
        'Added: a winter theme (can be switched off) and you can install the tracker as an app',
        'Updated: Season 1 is over and Seasonal tracking is paused. Your progress stays saved',
        'Updated to the latest TarkovTracker version',
      ],
    },
  },
  {
    date: '2026-11-30',
    label: { de: 'Season-2-Planer und Einrichtung', en: 'Season 2 planner and setup' },
    bullets: {
      de: [
        'Hinzugefügt: Der Season-2-Planer (UNTAR Control) ist in der linken Leiste. Die Werte sind vorläufig und können sich ändern; Beginn und Ende der Season sind noch unbekannt. Deine Auswahl wird in deinem Konto gespeichert',
        'Hinzugefügt: Eine Einrichtung für neue Konten: Tarkov.dev-Profil und EFT-Logs importieren oder Level, Fraktion und Edition direkt einstellen. Sie erscheint auf dem Dashboard, solange noch kein Fortschritt gespeichert ist',
        'Hinzugefügt: Hideout-Karte, Boss-Spawns auf den Karten, Händler-Reputation aus Quest-Belohnungen und eine übersichtlichere Skill-Verwaltung',
        'Aktualisiert auf die neueste TarkovTracker-Version (1.91)',
      ],
      en: [
        'Added: the Season 2 planner (UNTAR Control) is in the left sidebar. The values are provisional and may change; the start and end of the season are not known yet. Your picks are saved to your account',
        'Added: a setup for new accounts: import your Tarkov.dev profile and EFT logs, or set level, faction and edition directly. It shows on the dashboard until some progress is saved',
        'Added: a hideout map, boss spawns on the maps, trader reputation from quest rewards and a clearer skill manager',
        'Updated to the latest TarkovTracker version (1.91)',
      ],
    },
  },
  {
    date: '2026-11-22',
    label: { de: 'Bitte Einstellungen prüfen', en: 'Please check your settings' },
    bullets: {
      de: [
        'Die automatische Level-Berechnung gibt es nicht mehr, ebenso den XP-Abgleich in den Einstellungen. Dein gespeichertes Level bleibt erhalten, wird aber nicht mehr aus deiner Erfahrung berechnet. Wenn du die Automatik genutzt hast: Prüfe dein Level und stelle es bei Bedarf selbst ein, per Klick auf die Level-Zahl in der linken Leiste oder unter Einstellungen > Fortschritt.',
        'Die Hideout-Optionen „Bereit zum Bauen zuerst sortieren“ und „Fertige Stationen einklappen“ wurden entfernt, es gibt dafür keinen Ersatz. Wenn du sie eingeschaltet hattest, sind sie jetzt aus.',
        'Dein Quest- und Hideout-Fortschritt bleibt vollständig erhalten.',
      ],
      en: [
        'Automatic level calculation is gone, and so is the XP adjustment in the settings. Your saved level is kept, but it is no longer worked out from your experience. If you used the automatic mode, please check your level and set it yourself if needed, by clicking the level number in the left sidebar or under Settings > Progression.',
        'The hideout options "Sort ready to build first" and "Collapse completed stations" were removed and have no replacement. If you had them switched on, they are off now.',
        'All your task, hideout and other progress stays fully intact.',
      ],
    },
  },
  {
    date: '2026-11-22',
    label: { de: 'Stammtisch-Update', en: 'Stammtisch update' },
    bullets: {
      de: [
        'Aktualisiert auf die neueste TarkovTracker-Version (1.90). Das Stammtisch-Design und die Farben bleiben, wie sie sind',
        'Hinzugefügt: Etagen-Hinweise, Extract-Voraussetzungen und ein Schalter für Transit-Orte auf den Karten. Die Karten merken sich, welche Ebenen du ausgeblendet hast',
        'Hinzugefügt: Aufgaben lassen sich aus den Listen ausblenden. Benötigte Gegenstände ignorieren die Ziele ausgeblendeter Aufgaben',
        'Verbessert: Aufgabenkarten sind übersichtlicher, mit einfacheren Aktionen, verständlichen Voraussetzungen, Erklärungen zu Händlerstufen, Waffen-Bauteilen und Wartezeiten. Die Händleransicht ist nach den Aufgabengruppen des Spiels gegliedert',
        'Hinzugefügt: Nächste Schritte und Freischalt-Hinweise für die Storyline, mit einer Kapitelleiste im Stil des Spiels',
        'Hinzugefügt: Suche direkt in der oberen Leiste und eine kompakte „Als Nächstes“-Liste auf der Startseite',
        'Hinzugefügt: Prestige im PvE-Modus. Dein Fortschritt wird zuverlässiger gespeichert und synchronisiert, auch bei sehr großen Datenmengen',
        'Verbessert: Der Import aus den EFT-Logs unterscheidet jetzt Spielmodi und Quest-Zustände',
        'Verbessert: Die Anmeldung über dein Stammtisch-Konto ist sicherer. Du musst nichts tun',
        'Aktualisiert: „Problem melden“ und die Discord-Links führen jetzt zum Stammtisch-Discord',
        'Aktualisiert: Datenschutz und Nutzungsbedingungen verweisen auf die Seiten des Stammtischs. Dein Konto löschst du in den Kontoeinstellungen auf tarkov-stammtisch.de',
      ],
      en: [
        'Updated to the latest TarkovTracker version (1.90). The Stammtisch design and colours stay as they are',
        'Added floor hints, extract requirements and a transit locations toggle on the maps. The maps remember which layers you hid',
        'Added the option to hide tasks from your task lists. Needed items ignore the objectives of hidden tasks',
        'Improved task cards with simpler actions, plain-language requirements, explanations of trader tiers, weapon build parts and time gates. The trader view is split by in-game task group',
        'Added Storyline next steps and unlock guidance, with an in-game style chapter list',
        'Added search right in the top bar and a compact "Up next" list on the start page',
        'Added prestige for PvE. Your progress now saves and syncs more reliably, even with very large amounts of data',
        'Improved the EFT log import, which now tells game modes and quest states apart',
        'Improved the login with your Stammtisch account, which is now more secure. You do not need to do anything',
        'Updated "Report a problem" and the Discord links, which now lead to the Stammtisch Discord',
        'Updated privacy and terms to point to the Stammtisch pages. You delete your account in the account settings on tarkov-stammtisch.de',
      ],
    },
  },
];
export const parseForkChangelogLocale = (value: unknown): ForkChangelogLocale => {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === 'string' && raw.trim().toLowerCase().startsWith('de') ? 'de' : 'en';
};
export const forkChangelogItems = (locale: ForkChangelogLocale): ChangelogItem[] =>
  FORK_CHANGELOG_ENTRIES.map((entry) => ({
    date: entry.date,
    label: entry.label[locale],
    bullets: [...entry.bullets[locale]],
  }));
