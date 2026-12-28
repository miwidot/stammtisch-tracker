# Runbook — Prototyp-Aufbau und Betrieb

**Zweck:** Dieses Dokument beschreibt den kompletten Aufbau so, dass jemand ohne Vorwissen ihn nachvollziehen, reparieren oder neu errichten kann. Es ersetzt bewusst das Gedächtnis einer Arbeitssitzung.

Stand: **2026-11-22** (Betrieb: §7c; Abschnitte 3 bis 5 sind der Aufbau von 2026-08) · App: Upstream nach v1.90.0 · Analyse + Entscheidungen: [Epic #1293](https://github.com/miwidot/tarkov-stammtisch/issues/1293) · Abweichungen: [FORK.md](./FORK.md) · Daten-Overlay: eigenes Repo mit eigenem FORK.md (siehe §2)

---

## 1. Worum es geht

Der eigene Quest-Tracker von Tarkov Stammtisch ist durch den BSG-Umbau des Quest-Systems (Level-Limits aufgelöst, Punktesystem) kaputt. Statt ihn neu zu bauen, übernehmen wir [tarkovtracker.org](https://github.com/tarkovtracker-org/TarkovTracker) (GPL-3, Nuxt 4 SPA + Supabase) als Fork, betreiben ihn selbst und legen einen möglichst kleinen Patch darüber: eigenes Theme, eigene Navbar, **unser Login**, eigene Zusatz-Features, deutsche Quest-Übersetzungen.

**Warum das trägt:** Upstream speichert Quest-Definitionen gar nicht — es gibt keine Quest-Tabelle und keinen Sync-Job. Die Daten kommen zur Laufzeit aus `json.tarkov.dev` durch eine Cache-Pipeline. Deshalb überstehen sie Spielumbauten mit punktuellen Adapter-Fixes, während unser DB-Schema daran zerbrochen ist. Details in #1293.

**Lizenz:** GPL-3.0, **nicht** AGPL. Reiner Selbstbetrieb löst keine Pflicht zur Quelltext-Herausgabe aus.

---

## 2. Repos

**Drei Repos gehören zusammen** — wer hier weitermacht, sollte alle drei kennen:

| Repo                                    | Zweck                                               | Sichtbarkeit |
| --------------------------------------- | --------------------------------------------------- | ------------ |
| `miwidot/stammtisch-tracker`            | Tracker-App, unser Arbeits-Fork (**dieses Repo**)   | privat       |
| `miwidot/stammtisch-tracker-overlay`    | **Spieldaten-Overlay** — deutsche Quest-Korrekturen | privat       |
| `miwidot/tarkov-stammtisch`             | unser Hauptsystem (Login, SSO-Brücke)               | privat       |
| `MiwiDots/TarkovTrackerNuxt`            | nur für PRs zurück an TarkovTracker                 | öffentlich   |
| `MiwiDots/tarkov-data-overlay`          | nur für PRs zurück an das Overlay (Remote `mirror`) | öffentlich   |
| `tarkovtracker-org/TarkovTracker`       | Upstream der App (GPL-3)                            | öffentlich   |
| `tarkovtracker-org/tarkov-data-overlay` | Upstream des Overlays (**MIT**)                     | öffentlich   |

**Warum ein separater öffentlicher Fork:** Ein privates Repo kann kein GitHub-Fork eines öffentlichen sein und keine PRs upstream stellen. Der öffentliche Fork existierte bereits und wird ausschliesslich für Rückgaben benutzt.

> ⚠️ **„Overlay" bedeutet drei verschiedene Dinge.** Das **Spieldaten-Overlay** (eigenes Repo, Quest-Korrekturen als JSON). Das **Theme** des Trackers (Farben, in diesem Repo in `tailwind.css`/`app.config.ts`). Und die **OBS-Overlays** für Streams auf der Hauptseite. Nicht verwechseln.

### Das Spieldaten-Overlay (eigenes Repo, eigenes FORK.md)

Der Tracker unterstützt **genau eine** Overlay-Quelle. Zeigt `OVERLAY_URL` auf eine eigene Datei, ist das Upstream-Overlay **komplett weg** — gemessen: Task-Anzahl sprang 487 → 517, weil ~30 per `disabled: true` gefilterte Tasks zurückkamen, und alle 211 Korrekturen fehlten.

Deshalb der zweite Fork. `src/overrides/locales/de.json5` war anfangs eine **neue Datei** — seit PR #280/#281 gehoert sie **upstream mit**, unser Deutsch liegt also dort. Der Build sammelt sie automatisch ein (keine Sprach-Allowlist).

⚠️ Damit sind Konflikte in dieser Datei nicht mehr ausgeschlossen. Rein kosmetische Umformatierungen darin kosten bei jedem Merge — eine Kommentar-Vereinheitlichung erzeugte 17 Konflikte, von denen zwei stillschweigend Inhalte zurueckdrehten.

```bash
git clone git@github.com:miwidot/stammtisch-tracker-overlay.git
cd stammtisch-tracker-overlay && npm install
npm run build          # -> dist/overlay.json (211 Korrekturen + unser Deutsch)
npm run check-overrides # was hat Upstream inzwischen selbst gefixt?
```

**Faustregel:** „Der deutsche Text ist falsch" → unser Fork. „Die Daten sind falsch" → PR an Upstream (MIT, unkompliziert).

### Remotes in diesem Repo

```bash
origin    git@github.com:miwidot/stammtisch-tracker.git
upstream  https://github.com/tarkovtracker-org/TarkovTracker.git
```

### Upstream nachziehen

```bash
git fetch upstream
git merge upstream/main          # danach FORK.md-Rauchtest durchgehen!
git push origin main
```

Erster Durchlauf (2026-08-20): 28 Commits, 1111 Zeilen, **null Konflikte**.

---

## 3. Prototyp auf stammdev

Öffentlich: **https://trackerdev.tarkov-stammtisch.de**

### Übersicht

```
Internet -> Cloudflare -> nginx (stammdev)
                            |
    /auth/v1/ /rest/v1/ /functions/v1/ /realtime/v1/  -> 127.0.0.1:8200  (Supabase-Gateway)
    alles andere                                       -> 127.0.0.1:3101  (Nuxt-App)
```

**Same-Origin mit Absicht:** App und Supabase teilen sich einen Host, getrennt nur über Pfade. Spart die zweite Subdomain, vermeidet Cross-Origin-Freigaben komplett, halbiert die Angriffsfläche. Kollisionsgeprüft — die App hat `/auth/callback`, wir proxien `/auth/v1/`.

### Verzeichnisse auf stammdev

| Pfad                                                | Inhalt                                                                                                     |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `~/tracker-build-proto/TarkovTracker-sync-20261121` | aktueller Clone dieses Forks (origin = unser Repo); der alte `TarkovTracker` liegt unbenutzt daneben (§7c) |
| `~/tracker-build-proto/proto.env`                   | Build-/Laufzeit-Envs                                                                                       |
| `~/tracker-build-proto/start-proto.sh`              | Startskript (sourced `proto.env`)                                                                          |
| `~/tracker-build-proto/app.log`                     | Laufzeit-Log                                                                                               |
| `~/supabase-proto/supabase-src/docker`              | Supabase-Stack (Compose-Projekt `supaproto`)                                                               |
| `~/supabase-proto/*.mjs`                            | Testskripte (`e2e2.mjs` = Login-E2E, `rt4/rt5/rt6.mjs` = Realtime)                                         |
| `*.orig` neben Compose/Envoy-Dateien                | Originale vor unseren Kürzungen                                                                            |

### App steuern

```bash
# Status
ssh stammdev "ss -tlnp | grep 3101; tail -5 ~/tracker-build-proto/app.log"

# Neu bauen (nach git pull)
ssh stammdev "cd ~/tracker-build-proto/TarkovTracker-sync-20261121 && source ~/tracker-build-proto/proto.env && CI=true pnpm run build"

# Neu starten — WICHTIG: PID über den Port ermitteln, nicht per Pfad-Muster
ssh stammdev "ss -tlnp | grep 3101"          # PID ablesen
ssh stammdev "kill <PID>; sleep 3"
ssh stammdev "cd ~/tracker-build-proto && setsid nohup ./start-proto.sh > app.log 2>&1 < /dev/null &"
```

⚠️ **Port 3101 ist fix** — der nginx-Upstream zeigt fest dorthin.

⚠️ **`pkill -f 'tracker-build-proto/...'` funktioniert NICHT.** Der Prozess läuft mit _relativer_ Kommandozeile (`node .output/server/index.mjs`), das Muster trifft ihn nicht. Symptom, wenn man es trotzdem so macht: der alte Prozess läuft weiter und hält Port 3101, der neue kann nicht binden und stirbt still. Die Seite antwortet dann mit **200**, liefert aber das HTML des _alten_ Builds — dessen JS-Dateien nach dem Rebuild nicht mehr existieren. Im Browser: **komplett leere Seite**, im `app.log` ein Schwall `ENOENT ... .output/public/_nuxt/<hash>.js`, und der Entry-Chunk liefert über Cloudflare **520**.

Schnelltest, ob genau das vorliegt:

```bash
curl -s https://trackerdev.tarkov-stammtisch.de/ | grep -oE 'src="/_nuxt/[A-Za-z0-9_-]+\.js"' | head -1
# den gefundenen Pfad abrufen — 200 = gesund, 520/500 = alter Prozess serviert altes HTML
```

### Supabase steuern

```bash
ssh stammdev "cd ~/supabase-proto/supabase-src/docker && docker compose -p supaproto ps"
ssh stammdev "cd ~/supabase-proto/supabase-src/docker && docker compose -p supaproto logs -f auth"
ssh stammdev "cd ~/supabase-proto/supabase-src/docker && docker compose -p supaproto up -d"

# NIE ausfuehren: `down -v` loescht den Stack samt Daten. Container und Volumes werden nicht geloescht (§7c); Anhalten per `stop`.
```

### Deploy-Key

Der Clone auf stammdev zieht aus dem **privaten** Repo über einen dedizierten, **read-only** Deploy-Key:

- Key: `~/.ssh/id_tracker_fork` · SSH-Host-Alias: `github-tracker`
- Remote-URL: `git@github-tracker:miwidot/stammtisch-tracker.git`

⚠️ **Ein GitHub-Deploy-Key darf nur an EINEM Repo hängen.** Die bereits vorhandenen Keys auf stammdev sind für `tarkov-stammtisch` vergeben — deshalb der eigene Key. Symptom bei falschem Key: `ERROR: Repository not found` (heisst „keine Berechtigung", nicht „existiert nicht").

---

## 4. Supabase-Minimalstack

**6 Container** statt der 11 des Standard-Setups:

```
db · api-gw (envoy) · auth · rest · realtime · functions
```

**Entfernt und warum:**

| Weg                    | Grund                                                                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `studio`               | Admin-UI mit `service_role`-Rechten, nur Basic-Auth-geschützt — und die Basic-Auth sitzt am Gateway, nicht am Studio. Owner-Vorgabe. |
| `meta`                 | existiert nur für Studio                                                                                                             |
| `storage` + `imgproxy` | `git grep "storage.from("` = 0 Treffer, Avatare kommen aus OAuth-Metadaten                                                           |
| `supavisor`            | kein Dienst verbindet darüber, die App hat gar keinen Postgres-Treiber. Nebeneffekt: Host-Ports 5432/6543 verschwinden.              |
| `analytics` + `vector` | seit einiger Zeit ohnehin nicht mehr im Default-Compose (liegen im Logs-Overlay)                                                     |

⚠️ **Beim Neuaufbau zwingend:** `depends_on: studio` aus dem Service `api-gw` entfernen. Sonst startet der Stack nicht (Kette `studio -> api-gw -> functions`). Ausserdem Cluster/Routen `studio`/`meta`/`storage` aus `volumes/api/envoy/cds.yaml` und `lds.template.yaml` streichen.

⚠️ **Reihenfolge beim Neuaufbau:** `utils/generate-keys.sh` + `utils/add-new-auth-keys.sh` **vor** dem Ausdünnen laufen lassen — das zweite Skript ändert auch `docker-compose.yml`.

⚠️ **Ports binden per Default auf 0.0.0.0.** Explizit `127.0.0.1:` davorsetzen (`API_GW_HTTP_PORT=127.0.0.1:8200`).

### Migrationen

112 Stück, angewendet per `psql` im db-Container. **Eine Sonderbehandlung nötig:**
`20260804043344_add_seasonal_team_index_concurrently.sql` beginnt mit `-- supabase:disable-transaction` — eine Direktive, die nur die Supabase-CLI versteht. Mit `psql --single-transaction` bricht sie:

```
ERROR: CREATE INDEX CONCURRENTLY cannot run inside a transaction block
```

→ Diese eine Datei ohne `--single-transaction` fahren.

**Reihenfolge:** Stack hoch → `auth` healthy abwarten (sonst existiert `auth.users` nicht) → migrieren → Functions deployen → App bauen.

`pg_cron`, `hypopg`, `index_advisor` sind im Image enthalten und vorgeladen — keine Zusatzarbeit.

### Fehlende Publication-Einträge (eigene Migration nötig)

Upstream registriert nur 4 der 6 abonnierten Tabellen für Live-Updates. **`teams` und `user_system` fehlen:**

```sql
ALTER PUBLICATION supabase_realtime ADD TABLE public.teams;
ALTER PUBLICATION supabase_realtime ADD TABLE public.user_system;
```

### Edge Functions

Kein Sync-Mechanismus. Dateien nach `volumes/functions/<name>/` kopieren, **zentrale** `deno.jsonc`-Importmap pflegen (per-Function-`deno.json` ignoriert der Router), dann `docker compose restart functions`.
Nötig sind 6: `team-create`, `team-join`, `team-leave`, `team-kick`, `account-delete`, `token-create`.

---

## 5. Konfiguration — die Fallstricke, die still zuschlagen

| Env                             | Ohne sie passiert                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV=production`           | Client fällt in den **Offline-Stub**, Supabase im Frontend komplett tot                                                   |
| `APP_URL` + `API_ALLOWED_HOSTS` | **403 auf allen `/api/*`** — Default fällt auf `tarkovtracker.org` zurück                                                 |
| `SUPABASE_URL` (Build-Zeit!)    | CSP wird beim Bauen erzeugt → Browser blockt REST **und** WebSocket                                                       |
| `API_TRUST_PROXY=true`          | jede Client-IP ist die von nginx → IP-Rate-Limits wertlos                                                                 |
| `CI=true`                       | Production-Build wirft wegen fehlender Stripe-Keys                                                                        |
| `SUPABASE_ALLOWED_ORIGINS`      | wird vom Standard-Compose **nicht** an `functions` durchgereicht; CORS hängt sonst allein am Gateway                      |
| `OVERLAY_URL`                   | **https, http nur Loopback oder `file:` unter `OVERLAY_FILE_ROOT`** (FORK.md §4), sonst **stiller** Fallback auf Upstream |

**Merksatz:** Diese App ist eine SPA mit `ssr: false`. Sehr viel wird **beim Bauen** eingebacken, nicht zur Laufzeit gelesen. Adressänderung = Neubau, nicht Neustart.

### nginx

⚠️ **Kein separater Port-80-Block mit blindem `return 301 https://`** — hinter Cloudflare ergibt das eine Redirect-Schleife (`ERR_TOO_MANY_REDIRECTS`), weil CF die Origin-Verbindung über HTTP aufbaut. Stattdessen ein server-Block für 80+443 mit bedingtem Redirect über `$http_cf_visitor` / `$http_x_forwarded_proto` (Muster aus `devstamm.conf`).

Zertifikat: `/etc/nginx/ssl/cf.pem` — dasselbe wie die anderen Subdomains, ohne Hostnamen-Einträge, wird von Cloudflare nicht geprüft. **Kein certbot nötig.**

Gesperrt (404): `/auth/v1/admin`, `/storage/v1/`, `/pg/`, `/graphql/v1`, `/mcp`, Dotfiles, `.env`/`.key`/`.pem`/`.sql`/`.bak`.

⚠️ **`/auth/v1/admin` ist öffentlich gesperrt.** Unser Login-Weg nutzt die Admin-API — der läuft serverseitig direkt gegen `127.0.0.1:8200`, an nginx vorbei. Das ist Absicht und das Muster für die spätere Anbindung.

**`proxy_cache` für `/api/tarkov/*`:** früher Pflicht (Daten kamen zur Laufzeit von `json.tarkov.dev`), heute optional: die Spieldaten liegen im lokalen Verzeichnis `TARKOV_DATA_DIR` (§7c, FORK.md §2.3).

---

## 6. Der Login-Weg (bewiesen)

Discord/Twitch sind im selbstgehosteten GoTrue **absichtlich nicht konfiguriert** — der Login läuft ausschliesslich über unser Hauptsystem. Zwei Anmeldewege wären doppelte Kontenverwaltung und ein Weg an uns vorbei.

**Warum es nicht anders geht:** Deren Schema hat Fremdschlüssel direkt auf `auth.users` und 19 Tabellen mit Row Level Security auf `auth.uid()`. Eine „fremd ausgestellte" Session ohne echten `auth.users`-Eintrag ist wertlos — jeder Schreibzugriff verletzt den Fremdschlüssel. Selbstsignierte JWTs und Third-Party-Auth scheiden damit aus.

**Der Weg, der funktioniert** (praktisch verifiziert, ohne SMTP):

1. `auth.admin.createUser()` — serverseitig, service_role, gegen `127.0.0.1:8200`
2. `auth.admin.generateLink({ type: 'magiclink' })` → `hashed_token`, **kein Mailversand**
3. Client: `auth.verifyOtp({ token_hash, type: 'magiclink' })` → echte Session mit Access- und Refresh-Token

Danach feuert der Trigger `on_auth_user_created`, die Fremdschlüssel halten, `auth.uid()` stimmt, Refresh funktioniert.

**Auflagen:**

- Der `hashed_token` ist ein Account-Takeover-Primitive: einmalig, kurze TTL, an unsere Session gebunden, nie in URLs die geloggt werden
- `service_role`-Key ausschliesslich serverseitig
- Rate-Limit `token_verifications` hochsetzen (Default 30 / 5 min **pro IP** — alle User kommen über dieselbe Proxy-IP)
- Zuordnung über eigene Mapping-Tabelle bei uns, **nicht über E-Mail raten**
- `user_metadata` (name, avatar_url) beim Anlegen selbst befüllen, sonst bleibt die UI leer

Testskript: `~/supabase-proto/e2e2.mjs`

---

## 7. Deutsche Quest-Inhalte

Deutsche Quest-Texte laufen bereits durch deren Pipeline (`tasks_de` mit `tasks_en` als Fallback, per JSONPath gemerged). Unsere Overrides setzen auf der **Overlay-Ebene** direkt danach an:

```
OVERLAY_URL -> unsere Overlay-JSON (https oder file:, siehe §7c)
```

Struktur:

```json
{
  "$meta": { "version": "stammtisch-1" },
  "locales": { "de": { "tasks": { "<taskId>": { "name": "..." } } } }
}
```

⚠️ **`$meta.version` ist Pflicht.** Fehlt sie, wird das komplette Overlay **still verworfen** — keine Fehlermeldung, die Übersetzungen sind einfach weg.
⚠️ **https, http nur auf Loopback oder `file:` unter `OVERLAY_FILE_ROOT`** (FORK.md §4); bei https max. 3 Weiterleitungen, Ziele ebenfalls https.

**UI-Strings** (nicht Quest-Inhalte) gehen **nicht** in `app/locales/de.json` — die ist Crowdin-verwaltet und überschreibt uns bei jedem Merge. Stattdessen eine eigene Datei über die Locale-Registrierung in `nuxt.config.ts`:

```ts
files: code === 'de' ? ['de.json', 'de.overrides.json'] : [`${code}.json`];
```

Der Weg über `app/i18n.config.ts` **funktioniert nicht** (getestet: neue Schlüssel überleben, bei Kollision gewinnt `de.json`).

Deren `de.json` ist zu ~30 % unübersetzt (563 von 1886 Schlüsseln identisch mit Englisch).

---

## 7a. Wie Quest-Daten fliessen — und was bei Spielupdates mit dem Fortschritt passiert

> Am Code verifiziert (2026-08-21), nicht angenommen. Das ist der wichtigste Unterschied zu unserem alten Tracker.

### Es gibt keinen Quest-Sync

Upstream hat **keine Quest-Tabelle und keinen Sync-Job**. Alle 19 DB-Tabellen halten ausschliesslich _User_-Zustand (Fortschritt, Teams, Einstellungen, Admin). Quest-Definitionen werden **nie persistiert**.

Der Weg der Daten:

```
json.tarkov.dev  (statische JSON, pro gameMode)
      ↓  on-demand, keine Hintergrundjobs
/api/tarkov/tasks-core|-objectives|-rewards          (Nitro-Server-Routen)
      ↓  Sprach-Merge: tasks_<lang> + tasks_en als Fallback, per JSONPath
      ↓  Overlay drüber (unser Fork -> OVERLAY_URL)
      ↓  Cache: 12 h Standard (CACHE_TTL_DEFAULT=43200)
      ↓         24 h Item-Katalog (CACHE_TTL_EXTENDED=86400)
Client (Pinia-Stores + IndexedDB)
```

**Konsequenz:** Neue Spieldaten sind spätestens nach Ablauf der Cache-Zeit da. Nichts muss angestossen werden, es gibt keinen Job der schiefgehen kann.

### Fortschritt ist reines Nachschlagewerk

Gespeichert wird in `user_progress` / `user_game_mode_progress` als **JSONB**: `taskCompletions` und `taskObjectives`, jeweils als Map, gekeyt auf Task- bzw. Objective-**ID**.

**Der entscheidende Mechanismus:** Die Auswertung iteriert über die **aktuellen Tasks** aus der Live-Quelle (`metadataStore.tasks` → `relevantTasks`) und schlägt den gespeicherten Stand darin **nach**. Nicht umgekehrt.

Belegt in `app/composables/useDashboardStats.ts` (Nenner = `relevantTasks.value.filter(...).length`) und `app/stores/useProgress.ts` (`for (const task of metadataStore.tasks)`).

### Was bei einem Spielupdate passiert

| BSG ändert …                            | Verhalten                                                                       |
| --------------------------------------- | ------------------------------------------------------------------------------- |
| Quest **entfernt**                      | fällt aus dem Nenner; gespeicherter Eintrag wird nie mehr gelesen               |
| Quest **neu**                           | erscheint als offen im Nenner                                                   |
| **Ziele geändert** (neue Objective-IDs) | neue IDs starten offen, alte werden ignoriert → Quest wird wieder unvollständig |
| Quest per Overlay **deaktiviert**       | verschwindet aus der Liste wie ein entfernter                                   |

**Es gibt strukturell nichts, das den Fortschritt verfälschen könnte** — weil kein Prozess ihn anfasst. Die aktuellen Daten gewinnen immer.

> **Genau das war beim alten Tracker anders.** Dort standen Quests in unserer DB, und ein Sync, der Objectives änderte, hat die Completion-Rechnung still verfälscht. Deshalb sah der alte Plan (#1215) ein eigenes Ticket „Progress reconciliation on sync" vor. **Der Fork braucht das strukturell nicht.**

### Was bleibt: verwaiste Einträge

Wird eine Quest entfernt, bleibt ihr Eintrag im JSONB liegen — er wird nur nie wieder gelesen. Es gibt **keine** Bereinigung dafür.

Der Trigger `sanitize_user_progress_row` (Migration `20260215160000`) normalisiert die **Struktur** der Payload und entfernt unbekannte Top-Level-Felder — er räumt **keine** verwaisten Task-/Objective-IDs weg. _(Verifiziert; dass die Waisen dadurch harmlos, aber dauerhaft sind, ist die logische Folge — nicht separat gemessen.)_

Praktisch unkritisch: es sind ein paar Bytes pro entfallener Quest. Falls es je stört, wäre eine batched Bereinigung in einem Wartungsfenster der Weg — die Migration selbst weist explizit auf dieses Muster hin.

### Repariert wird nur eines: fehlgeschlagene Quest-Zweige

`app/stores/useTarkov.ts` enthält `clearFailedTaskObjectives()` — wenn eine Quest als „failed" markiert ist, werden deren Objective-Häkchen zurückgesetzt, und veraltete Failed-Flags ohne gültige Ursache werden gelöscht. Das ist Zweig-Logik (sich gegenseitig ausschliessende Quests), nicht Datenabgleich.

---

## 7b. Stand der Umstellung (2026-08-21)

**Fertig und live auf stammdev:**

- Tracker läuft unter `trackerdev.tarkov-stammtisch.de`, Theme/Branding/Footer in unserem Design
- **Login durchgehend:** Stammtisch-Konto → Tracker, kein zweiter Login. Im Browser verifiziert.
- **Login-Pflicht** für die ganze App (nur `/login` und `/auth/callback` offen)
- Nur DE/EN, Deutsch als Fallback
- Supporter/Community/GitHub/Resources/Migrations-Banner/„Neuigkeiten" entfernt
- Settings: „Tools & Integrations" und Discord-Karte raus
- **Alter Tracker im Hauptsystem ausgebaut** — 112 Dateien, 31.715 Zeilen. Alte Pfade leiten auf den neuen Tracker.

**Bewusst NICHT gemacht:**

- **Prisma-Modelle des alten Trackers stehen noch** (`TarkovQuest`, `TarkovProfile`, `TarkovQuestProgress`, `QuestKeyProgress`, `QuestTeam`, `QuestTeamMember`, `QuestContent`). Auf stammlive liegen dort **echte Nutzerdaten**: 338 Profile, 35.812 Fortschritts-Einträge, 15 Teams, 691 Schlüssel-Einträge.
  Würde man die Modelle entfernen, löscht der nächste `prisma db push` die Tabellen. `--accept-data-loss` ist projektweit hart gesperrt.
  **Sicherung existiert:** `stammlive:~/backup-tracker-20260820-190203.sql` (14 MB, alle 7 Tabellen, verifiziert).
  Der Schema-Rückbau ist ein **eigener, bewusster Schritt** mit eigener Freigabe.
- `TarkovQuest` wird weiterhin per Cron befüllt (`lib/tarkov-tracker/sync-quests.ts`, aufgerufen aus `src/discordbot/services/cronManager.ts`) — die Zahlen auf der Quest-Info-Seite hängen daran.

**Stand damals:** nur Prototyp auf stammdev. Seit 2026-10-23 läuft auf stammlive ein Live-Tracker (alter Codestand); der Produktivgang des neuen Stands steht in §7c.

---

## 7c. ÜBERGABE — Stand 2026-11-22 (Betriebsstand 2026-11-30 geprüft)

> **Stand 2026-11-30 (geprüft):** stammdev **und** stammlive laufen beide auf App-Commit `ff2cf93b` (Branch `sync/full-2026-11-21`). Die Angaben unten zu "live läuft den alten Code" (Stand 2026-09-24) und die Liste "Produktivgang" beschreiben den ersten Livegang und sind überholt; der nächste Schritt ist der Sync in §7d (Branch `sync/full-2026-11-30`, lokal vorbereitet, nicht gepusht).
>
> Wer hier neu einsteigt: **dieser Abschnitt zuerst.** Er beschreibt, wie der Tracker heute betrieben wird. Was vom Upstream abweicht und warum, steht in [FORK.md](./FORK.md) (am 2026-11-21 gegen den Code neu geschrieben, Commit `e6b06487`); das wird hier nicht wiederholt. Die Abschnitte 3 bis 5 sind der Aufbau von 2026-08 und werden dort, wo sie sich mit diesem Abschnitt widersprechen, hier übersteuert.

### Überblick

| Repo                                                                      | Zweck                                                                                                                                           |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `miwidot/stammtisch-tracker` (privat, dieses Repo, `FORK.md`)             | die Tracker-App; in Betrieb ist `ff2cf93b` (Branch `sync/full-2026-11-21`, Upstream nach v1.90.0), vorbereitet ist `sync/full-2026-11-30` (§7d) |
| `miwidot/stammtisch-tracker-overlay` (privat, eigenes `FORK.md`)          | das **Daten-Overlay** plus der Katalog-Erzeuger (Produzent)                                                                                     |
| `MiwiDots/TarkovTrackerNuxt`, `MiwiDots/tarkov-data-overlay` (öffentlich) | nur Spiegel für Pull Requests an Upstream, nie als Betriebsquelle                                                                               |

**„Overlay" heißt hier das Daten-Overlay**: JSON mit Korrekturen an den Quest-/Item-Daten von tarkov.dev. Nicht das Theme des Trackers und nicht die OBS-Overlays der Hauptseite (siehe §2).

Der Tracker läuft in **zwei getrennten Umgebungen**:

|             | trackerdev (stammdev)                                                                | live (stammlive)                                                                           |
| ----------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Host        | `trackerdev.tarkov-stammtisch.de`                                                    | `tracker.tarkov-stammtisch.de`                                                             |
| App-Prozess | `setsid nohup ~/tracker-build-proto/start-proto.sh`, **nicht pm2**, `127.0.0.1:3101` | pm2 `quest-tracker`, Skript `~/tracker/start-tracker.sh`, Env `live.env`, `127.0.0.1:3101` |
| Checkout    | `~/tracker-build-proto/TarkovTracker-sync-20261121` (`ff2cf93b`)                     | `~/tracker/TarkovTracker` (läuft `ff2cf93b`, geprüft 2026-11-30)                           |
| Env-Datei   | `~/tracker-build-proto/proto.env`                                                    | `~/tracker/live.env`                                                                       |
| Supabase    | Docker-Compose-Projekt `supaproto`, Gateway `127.0.0.1:8200`                         | eigener Stack `supalive`, Gateway `127.0.0.1:8200`                                         |

Auf stammdev liegt der alte Checkout `~/tracker-build-proto/TarkovTracker` (Stand `fd5e854`) weiter daneben, läuft aber nicht. **Docker-Container und -Volumes werden nie gelöscht** (kein `down -v`, kein `rm`, kein `prune`); Rückbau geht über `stop`/`start`. Im Compose-Verzeichnis liegt ein `reset.sh` von Upstream, das den Stack wischt: nie ausführen.

### trackerdev: Laufzeit

```bash
# Status
ssh stammdev "ss -tlnp | grep 3101; tail -5 ~/tracker-build-proto/app.log"
# Neustart: PID über den Port ermitteln (§3), killen, dann
ssh stammdev "cd ~/tracker-build-proto && setsid nohup ./start-proto.sh > app.log 2>&1 < /dev/null &"
```

Build im neuen Checkout: `source ../proto.env && CI=true NODE_ENV=production NITRO_PRESET=node-server pnpm run build` (pnpm 11.14.0 über corepack, Node `>=24.22.3`). Adressänderungen brauchen einen Neubau, keinen Neustart (§5). Nach dem Klonen einmal `git config merge.ours.driver true` (FORK.md §7).

Env-**Namen** in `proto.env` (Werte nie ins Dokument): `NODE_ENV`, `NITRO_PRESET`, `CI`, `NODE_OPTIONS`, `APP_URL`, `API_ALLOWED_HOSTS`, `NUXT_API_PROTECTION_ALLOWED_HOSTS`, `API_TRUST_PROXY`, `API_REQUIRE_AUTH`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `NUXT_SUPABASE_URL`, `NUXT_SUPABASE_SERVICE_KEY`, `NUXT_PUBLIC_TRACKER_HANDOFF_URL`, `NUXT_PUBLIC_ACCOUNT_DELETION_URL`, `NUXT_FORK_ACCOUNT_DELETE_SECRET`, `TARKOV_DATA_DIR`, `OVERLAY_URL`, `NEUTRAL_OVERLAY_URL`, `OVERLAY_FILE_ROOT`, `SUPA_ENV`. Bedeutung jeder Variable: FORK.md §2.2. Live nutzt dieselben Namen plus `OVERLAY_CACHE_BUSTER`.

### Overlay

- Der App-Server liest das Overlay per **`file://`** (kein HTTP, kein Umweg über Cloudflare): `OVERLAY_URL`, `NEUTRAL_OVERLAY_URL`, `OVERLAY_FILE_ROOT` (Regeln: FORK.md §4). Der App-Prozess muss die Dateien lesen dürfen.
- Checkout `~/overlay-fork` (Remote über den Deploy-Key-Alias `github-overlay`), Dateien in `dist/`: `overlay.json` und `overlay-neutral.json`.
- **Nicht öffentlich ausgeliefert:** nginx antwortet auf `/overlay.json`, `/overlay-neutral.json` und `/overlay-fork/` mit 404.
- **Vorsicht:** Der Produzent baut neu und überschreibt die in Git geführten `dist/overlay*.json`. Der Checkout ist deshalb im Normalfall schmutzig. Vor einem `git pull` zuerst `git status` prüfen und `git checkout -- dist/` (Overlay-FORK.md: „`dist/` fassen wir nicht an"), sonst bricht der Pull ab oder der Merge verhakt sich.
- **Version:** `git tag --merged HEAD --list 'v*'` (höchste Zahl). Fehlen die Upstream-Tags, wird eine viel zu niedrige Version gebaut. Die Tags `fork-2026-08/*` sind Sicherungen unserer alten August-Tags und zählen nicht.
- Die App cached das Overlay 1 h im Prozess (`OVERLAY_CACHE_BUSTER` erzwingt sofort), der Browser zusätzlich 12 h in IndexedDB (§10, „Zwei Caches").

### Produzent (Spieldaten)

Die App liest Quests, Items, Hideout und Strings aus `TARKOV_DATA_DIR` (zeigt auf `current`), nicht aus Cloudflare KV. Den Inhalt erzeugt der Produzent aus dem Overlay und `json.tarkov.dev` (Ablauf: Overlay-FORK.md „Katalog-Erzeuger").

- Cron-Wrapper `~/tracker-build-proto/run-producer.sh` ruft `scripts/producer/cron-run.sh` des Overlay-Repos:
  - `run` alle 12 h um :17, `check-age` stündlich um :47 (Alarm bei Release älter als 30 h).
  - Schreibt `~/tracker-data/releases/<id>` und hängt den Symlink `current` atomar um; behält 4 Releases.
  - Vor jedem Lauf `git fetch --tags origin`.
  - **Versions-Wächter:** Liegt die gebaute Version unter der des aktiven Releases, Exit-Code 3, `current` bleibt unberührt. Bewusster Rückschritt nur mit `PRODUCER_ALLOW_VERSION_REGRESSION=1`.
  - `PRODUCER_APP_URL` (öffentlicher https-Ursprung) bestimmt den User-Agent gegenüber `json.tarkov.dev`; auf stammdev die trackerdev-Adresse.
  - Das Verzeichnis `current` wird ohne App-Neustart gelesen.
- Den Tracker-Code für den Lauf holt der Produzent am Pin `scripts/producer/tracker.lock.json`; auf stammdev mit `TRACKER_REPO=git@github-tracker:miwidot/stammtisch-tracker.git` (der Standard-Key gehört zu einem anderen Repo). Alte Tracker-Checkouts (rund 1 GB je Pin) räumt nichts automatisch weg.
- **Nie über Sonntag 03:45 hinweg einen Batch laufen lassen** (siehe Migrationen: der Inaktivitäts-Cron würde dort laufen, bevor er ausgeplant ist). Ebenso nicht um 04:30 (täglicher `account-deletion-retry`).
- Fehlschlag oder veraltetes `producer-manifest.json`: Discord-Alarm. Sonst liefert die App still alte Daten.

**Warnung: Pin mitziehen, wenn das Overlay erweitert wird.** Erweitert man das Locale-Schema oder die Neutral-Overlay-Felder, muss der Pin (`scripts/producer/tracker.lock.json` im Overlay-Repo) auf einen App-Commit zeigen, dessen Allow-List in `neutralOverlay.ts` die neuen Felder akzeptiert. Sonst bricht der Produzent mit `[precompute] Invalid neutral overlay strings` ab, und das letzte gute Release bleibt aktiv (die App liefert still alte Daten).

- Reihenfolge: zuerst der App-Commit, dann Overlay-Änderung und Pin-Anhebung zusammen, dann Deploy.
- Ein neuer Pin legt einen frischen Tools-Checkout von rund 1,2 GB unter `~/.cache/stammtisch-overlay-producer` an. Alte Checkouts räumt nichts auf; nur von Hand und nur mit OK des Nutzers.
- Vorfall 2026-11-22: Overlay-Stand 6cb60ca scheiterte so und wurde durch den Pin b0dcdd2 behoben.

### nginx (beide Umgebungen)

Soll-Zustand (FORK.md §2.3 ist die Quelle; hier die Betriebsregeln):

- `real_ip` aus den Cloudflare-Adressbereichen; in **jedem** Proxy-Block `X-Forwarded-For` und `CF-Connecting-IP` mit `$remote_addr` überschreiben. Sonst lassen sich IP-Rate-Limits per direktem Aufruf des Origins fälschen (`API_TRUST_PROXY=true`). Der Origin ist an Cloudflare vorbei erreichbar.
- `/api/fork` öffentlich sperren (404).
- Overlay-Blöcke: `/overlay.json`, `/overlay-neutral.json`, `/overlay-fork/` liefern 404.
- Einspielen (die sudo-Schritte macht der User): Sicherungskopie der Konfiguration anlegen, dann `install -o root -g root -m 644 <neue Datei> /etc/nginx/sites-enabled/<vhost>.conf`, dann `nginx -t && systemctl reload nginx`. Rückbau genauso mit der Sicherungskopie. Die Sicherung liegt **außerhalb** von `sites-enabled`, sonst lädt nginx sie mit.
- **Nach dem Reload prüfen, dass die Worker neu gestartet sind** (Prozessstartzeit der `nginx: worker`-Prozesse). Ein vergessener Reload ist schon einmal passiert: die Datei war neu, der Dienst lief mit der alten Konfiguration.

### Kontolöschung

Nur über die Hauptseite (Hintergrund und Antworten: FORK.md §5).

- Die Hauptseite ruft `http://127.0.0.1:3101/api/fork/account-delete` über `TRACKER_INTERNAL_URL` mit `TRACKER_ACCOUNT_DELETE_SECRET`; Gegenstück im Tracker ist `NUXT_FORK_ACCOUNT_DELETE_SECRET`. Beide Werte müssen gleich sein, mindestens 32 Zeichen, nie im Repo oder Log.
- **Loopback-Gate:** von außen oder mit irgendeinem Proxy-Header 404, ohne Secret 401. `TRACKER_INTERNAL_URL` darf nicht die öffentliche Adresse sein.
- `NUXT_PUBLIC_ACCOUNT_DELETION_URL` verweist Nutzer auf die Profil-Einstellungen der Hauptseite (auf dev die dev-Hauptseite, nicht die Live-Adresse).
- Der Inaktivitäts-Cron `inactive-account-cleanup` ist deaktiviert (Fork-Migration `20261121150000`).
- **Offen:** Die Hauptseite ruft den Endpunkt im Code noch nicht auf (#1294, Plan: `app/api/user/delete-account` und `app/api/admin/users/[id]`).

### Migrationen

Es gibt keine Tracking-Tabelle: welche Migration angewendet ist, lässt sich nur aus dem Schema ablesen, und beide Stacks stehen unterschiedlich.

1. **Backup zuerst**, mit Zeitstempel in `~/backups/`: `pg_dumpall` als SQL (Cluster samt Rollen), `pg_dump -Fc` der Datenbank `postgres`, und ein `tgz` von `volumes/functions`. Größe, Kopf-/Fußzeile und `pg_restore -l` prüfen; eine Kopie von stammlive zusätzlich auf den Mac holen.
2. **Zuerst feststellen, was schon fehlt**, nicht nur die neuen Dateien zählen. Beispiel: `20260912085531` war auf stammdev nie angewendet und brach `fork_delete_account`; auf stammlive fehlte dieselbe Datei samt `20260912085904`.
3. Der Reihe nach anwenden, bei **erstem Fehler abbrechen** (`ON_ERROR_STOP=1`, kein Weiterlaufen). Neues Verzeichnis im Container (nicht das alte mitlaufen lassen), als Benutzer `postgres`. Besonderheit: `-- supabase:disable-transaction`-Dateien ohne `--single-transaction` (§4).
4. Danach pgTAP der Fork-Dateien (`supabase/tests/database/fork_*.test.sql`) und Rauchprüfungen: `cron.job` ohne `inactive-account-cleanup`, `fork_delete_account(<zufällige uuid>)` liefert `not_found`.
5. **Nie** Optionen verwenden, die Daten verwerfen. Rückbau: zuerst vorwärts reparieren; echte Rücknahme nur aus dem Dump, und dann zusammen mit der alten App (die RPCs wandern in `private`, die alte App läuft auf dem neuen Schema nicht).

Der Edge-Functions-Satz ist getrennt zu pflegen: `_shared`, `team-create`, `team-join`, `team-leave`, `team-disband`, `team-kick`, `token-create` nach `volumes/functions/` kopieren (überschreiben, nichts löschen), `shared/team-create-error` in die zentrale `deno.jsonc` eintragen, dann Container `functions` neu starten.

Bekannter Lärm: `account-deletion-retry` schlägt täglich fehl (`storage.objects` gibt es auf unserem Stack nicht; auf stammdev seit 2026-10-14). Harmlos, solange es keine Löschjobs gibt; offen ist, ob wir das abstellen.

### Prüfung nach jedem Deploy

- [ ] `/` liefert 200; der Einstiegs-Chunk aus `/` (§3, Schnelltest) auch (200, nicht 520)
- [ ] `/api/fork/*` von außen: 404
- [ ] `/overlay.json`, `/overlay-neutral.json`, `/overlay-fork/` von außen: 404
- [ ] `/api/tarkov/extract-requirements` zeigt `dataOverlay.version` (erwartete Version) und `sourceUrl` mit `file://`
- [ ] `/api/tarkov/strings?lang=de` liefert Deutsch; `bootstrap` und `tasks-core?lang=de` 200 (nicht 503)
- [ ] Ausgehende Verbindungen des App-Prozesses (`ss -tnp`) nur Loopback plus `assets.tarkov.dev`/`tarkov.dev`
- [ ] Danach FORK.md §8 (Rauchtest) durchgehen

**Entschieden, kein offener Punkt:** Cloudflares Web-Analytics-Beacon bleibt an. Es ist unser eigener Cloudflare-Account, die Daten gehen an niemand Fremdes, und die Minimal-CSP blockiert das Skript im Browser ohnehin. Daher nicht in der Prüfliste.

### Produktivgang (stammlive) — erster Livegang, erledigt

> Historisch: der Livegang auf `ff2cf93b` ist erfolgt (2026-11-30 geprüft). Die Liste bleibt als Vorlage für künftige Promotionen; für den nächsten Schritt gilt §7d. Ursprünglicher Text: live lief der **alte** Tracker (80 Nutzer), das Schema war hinter dem Code. Reihenfolge:

1. **Backup anlegen.** Auf stammlive existiert noch **kein** Supabase-Backup (das tägliche Skript sichert nur MySQL). Ohne verifiziertes, auf den Mac kopiertes Backup nichts weiter.
2. **Hauptseite zuerst:** PR dev→main mit dem State-Nonce-Login muss live sein, bevor der Tracker umgestellt wird, sonst wird jeder Login abgelehnt (FORK.md §3.1). Merge nur nach ausdrücklicher Freigabe, danach Deploy.
3. **Trockenlauf** der Migrationen auf einem Dump des Live-Stands (lokal beim User). **42 Migrationen** stehen aus (2 nie angewendete aus dem 2026-09-24-Stand, 38 Upstream, 2 Fork); der trackerdev-Lauf mit 14 beweist dafür nichts. Zielstand einfrieren (feste Commit-SHA, gepusht), dieselbe SHA vorher auf trackerdev geprüft.
4. Node auf `>=24.22.3` (stammlive läuft mit 24.22.1; derselbe Node versorgt die pm2-Prozesse der Hauptseite, danach `deploy.sh main --all` über `tarkov-deploy`). Der Live-Code selbst verlangt weniger, `engines` des Zielstands aber 24.22.3.
5. **nginx** auf Live-Stand der Härtung bringen: `proxy_set_header CF-Connecting-IP $remote_addr` und `X-Forwarded-For $remote_addr` in den App-/Auth-/Functions-Blöcken (der globale `real_ip` existiert dort schon), `/api/fork` sperren, Overlay-Blöcke (heute liefert live `/overlay.json` aus einer Kopie und kennt `/overlay-neutral.json` nicht).
6. **Produzent-Cron** auf stammlive (Wrapper mit Live-Pfaden und „LIVE"-Kennzeichnung im Alarm), Overlay-Checkout vorher bereinigen (schmutziges `dist/`, fremde pnpm-Dateien).
7. Neuer Checkout, Build mit niedriger Priorität außerhalb der Stoßzeit (Swap ist belegt), `live.env` um die neuen Namen ergänzen (neues Secret, **nicht** der Dev-Wert), App- und Functions-Umstellung im Wartungsfenster, nicht über Sonntag 03:45 oder 04:30.
8. **noindex** bleibt, bis entschieden ist, ob Live indexiert werden soll (`NUXT_PUBLIC_ALLOW_INDEXING` nicht setzen).
9. **Die Dev-Secrets vor dem Livegang rotieren** und auf Live eigene, neue Werte verwenden.
10. Tägliches Supabase-Backup einrichten, Prüfliste oben auf der Live-Adresse.

**Offene Entscheidungen** (nicht entschieden, nicht annehmen):

- Wartet Live, bis trackerdev dieselbe SHA einige Tage lief?
- Live indexierbar oder noindex?
- Overlay-Auslieferung live: nginx auf `overlay-fork/dist/*` oder Kopierschritt erweitern? (Seit dem `file://`-Weg ist das nur noch die Frage, wo die App liest; öffentlich bleibt 404.)
- Kontolöschung der Hauptseite (#1294) im selben Promotion-PR wie der State-Nonce oder getrennt?
- Auslaufen lassen oder abstellen: die täglichen `account-deletion-retry`-Fehler.
- Tägliches `pg_dumpall` für beide Supabase-Stacks (Vorschlag, nicht eingerichtet).
- Verwaiste Edge Function `team-members` auf live später entfernen (nur mit ausdrücklichem OK).
- App auf stammdev dauerhaft per `setsid nohup` oder auf pm2 wie live.

### Übersetzungsarbeit (Verfahren, Stand 2026-08, Zahlen nicht neu geprüft)

Unser Deutsch liegt bei Upstream (`tarkovtracker-org/tarkov-data-overlay`, PR #280/#281); der Overlay-Fork trägt keine Daten- oder Übersetzungsänderungen mehr (Overlay-FORK.md). Neue Übersetzungen und Datenkorrekturen gehen als PR an Upstream (über den Spiegel). Werkzeuge:

```bash
npm run status:locale de   # offen je Händler, Drift, wirkungslose Overrides
npm run check-overrides    # was hat upstream inzwischen selbst gefixt
npm run wiki:compare -- --all --cache   # tarkov.dev gegen das Wiki
npx vitest run             # u.a. Dubletten-Wächter und die Korrektur-Kopplung
```

**Die Falle, die zweimal zugeschlagen hat:** Eine Übersetzung folgt dem **korrigierten** Englisch, nicht dem der API. `overrides/tasks.json5` ersetzt falsches Englisch (One-Way Ticket: API „any target", korrekt 15 Kopfschuss-Kills). Eine Drift-Prüfung gegen das rohe Bundle meldet solche Einträge fälschlich als veraltet. Heute wendet die Prüfung die Datenkorrekturen vorher an, und `tests/locale-follows-corrections.test.ts` schlägt an, wenn ein `// Was:` einer Korrektur widerspricht (deckt nur die vorhandenen Überschneidungen ab).

**`wiki:compare` ist ein Kandidatenfinder, kein Fehlerbericht.** Rund ein Sechstel sind gescheiterte Zuordnungen, `trustsWiki` steht bei allen auf `true`, Level- und XP-Abweichungen sind systematisch (vermutlich veraltete Wiki-Abschnitte). Gezielte Fragen lohnen, z. B. „Ziele mit abweichender Anzahl".

**Escort:** Der Tracker zeigte neun Ziele, das Spiel hat acht. Der Fehler sitzt in `the-hideout/tarkov-data-manager` (`data/changed_quests.json`, handgepflegtes 9. Ziel); unser Overlay macht es per `optional: true` unschädlich. Suppressions sind kein Auslieferungsmechanismus (stehen nicht im gebauten `overlay.json`), und `disabled` gibt es nur auf Task-Ebene. PR the-hideout/tarkov-data-manager#859 war approved, aber durch deren Automatisierung blockiert; den Override erst entfernen, wenn `check-overrides` ihn als überflüssig meldet. Aktueller Stand des PR nicht neu geprüft.

**„Glory to CPSU" steht zweimal da:** zwei echte Tasks (`639135b0…47d7` aus dem Spiel raus, `64f5aac4…14c2` aktuell). Den Namenskonflikt erzeugt eine upstream-Datenkorrektur in `overrides/tasks.json5` (Commit `045c943`), die den englischen Namen **über** das deutsche Bundle legt (Korrekturen wirken vor den Locale-Overlays). **Lehre:** vor dem Flicken in `de.json5` prüfen, ob `overrides/tasks.json5` denselben Task anfasst, sonst versteckt ein Locale-Override den eigentlichen Fehler dauerhaft. Sauberer Weg: die Umbenennung upstream zurückziehen, noch nicht gemeldet.

Der Übersetzungsstand ändert sich laufend; aktuelle Zahlen liefert `status:locale de`, nicht dieses Dokument.

---

## 7d. Upstream-Sync 2026-11-30 und Season-2-Planer (lokal vorbereitet, nichts gepusht)

**Stand (überholt, siehe 7e): `191f856d` mit diesem Sync läuft inzwischen in Produktion.** Ursprünglicher Stand: App-Branch `sync/full-2026-11-30` (Basis `ff2cf93b`, Merge von Upstream `c5d1a9fb`, v1.91, 62 Commits), Overlay-Branch `feat/season-preview-catalog` (Basis `b9acf5f5`). Beides liegt nur lokal; **der Besitzer prüft, bevor irgendetwas gepusht, gemergt oder deployt wird.** Konflikte, Schalter und Prüfzahlen: FORK.md (Abschnitt 3.18 bis 3.21) und der Merge-Commit.

### Ein Release, eine Reihenfolge

Sync und Planer gehen **zusammen** raus. Damit der Planer beim ersten Start der neuen App funktioniert:

1. **Overlay zuerst** (für die alte App folgenlos): `feat/season-preview-catalog` im Overlay-Repo nach `main`, auf dem Server `git pull` im Overlay-Checkout (vorher `git checkout -- dist/`, siehe oben), dann **einen** Produzentenlauf (`cron-run.sh run` oder `npm run build:catalogs`). Prüfen: `producer-manifest.json` des neuen Release enthält `seasonPreview`, und die Datei `season-preview-untar-control` liegt im Release. Die alte App ignoriert die zusätzliche Datei.
2. **Pin nur bei Bedarf bewegen.** Die Vorschau läuft nicht durch den Tracker-Produzenten, der Pin `tracker.lock.json` bleibt, solange die Allow-List der App für das Neutral-Overlay keine neuen Felder braucht (Warnung in 7c). Ändert sich der Pin, gilt die Reihenfolge aus 7c: erst App-Commit pushen, dann Pin im Overlay.
3. **Datenbank sichern, Migrationen nach der Liste unten** auf stammdev, dann (nach einigen Tagen Laufzeit, Entscheidung offen) auf stammlive.
4. **App:** Checkout `sync/full-2026-11-30`, `pnpm install --frozen-lockfile`, Build (7c), Neustart. Danach FORK.md §8 und die Prüfpunkte unten.
5. Rückweg: `current` zeigt weiter auf ein Release; die alte App läuft auf dem migrierten Schema (alle hier angewendeten Migrationen sind additiv). Rückbau der App ist ein Checkout von `ff2cf93b` plus Neustart.

**Bedingung für die Quelle des Planers:** Die App liest die Vorschau aus dem eigenen Katalog (`TARKOV_DATA_DIR/current`), solange Upstreams Quelle (token-geschützte GitHub-Adresse) nicht für alle lesbar ist. Rückkehr zu Upstreams Abruf, sobald sie ohne Token lesbar ist (FORK.md 3.18).

### Migrationen: Anwendungsliste (nichts davon wurde ausgeführt)

Quelle der Wahrheit: `supabase/fork-migration-plan.json` (ein Test schlägt an, wenn eine neue Upstream-Migration nicht eingeordnet ist). Dateien bleiben wie bei Upstream. Es gibt keine Tracking-Tabelle: zuerst feststellen, was schon da ist (`to_regclass`, `information_schema`), Backup nach §7c.

| Migration                                             | Entscheidung                 | Inhalt und Hinweise                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `20261121121946_api_request_activity`                 | **überspringen**             | Telemetrie (Tokenanfragen mit Client-Namen und Kontingent). Der einzige Aufrufer (`useApiTokenActivity`) ist hinter `API_ACTIVITY_ENABLED=false` und ruft die RPC nie auf. Die Datei sortiert vor unseren Fork-Migrationen `20261121140000/150000`; bei einem Neuaufbau in Dateireihenfolge diese Datei auslassen.                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `20261121122524_allow_profile_handle_renames`         | **teilweise**                | Anwenden: `alter table ... add column renamed_at`, Funktion `private.enforce_profile_handle_rename_cooldown`, `revoke execute`, Trigger. **Weglassen:** `grant update (handle) on public.profile_handles to authenticated;` und `create policy "Rename own profile handle" on public.profile_handles ...`. Mit beiden dürfte jeder Nutzer sein Handle direkt über PostgREST umbenennen, auch ohne Oberfläche. Die Fork-Migration `20261130090000` unten macht das auch bei einem Neuaufbau in Dateireihenfolge sicher. Wurde die ganze Datei angewendet: `revoke update (handle) on public.profile_handles from authenticated; drop policy "Rename own profile handle" on public.profile_handles;`. Sortiert ebenfalls vor `20261121140000`. |
| `20261123095052_add_shared_profile_supporter_badges`  | **anwenden**                 | Spalte `user_preferences.show_supporter_badge` (der Einstellungs-Sync schreibt sie) und eine View nur für `service_role`. Ohne die View würde die Profil-Route bei jeder Anfrage eine Warnung loggen; mit `SUPPORTER_UI_ENABLED=false` fragt sie die View ohnehin nicht ab. Ohne Supporter bleibt die View leer.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `20261123165750_correct_kord_breach_season_end`       | **anwenden**                 | Saisonende 2026-12-07 09:00 UTC (`private.active_season_ends_at`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `20261124180107_season_two_modifier_plans`            | **anwenden**                 | Tabelle der gespeicherten Planer-Auswahl. RLS: nur der Besitzer liest, fügt ein, ändert; kein `delete`-Recht, kein `anon`. `user_id` verweist mit `on delete cascade` auf `auth.users`, daher entfernt `fork_delete_account` (löscht `auth.users`) den Plan mit. Geprüft durch `supabase/tests/database/fork_season_two_plan_account_delete.test.sql` (nicht lokal ausgeführt).                                                                                                                                                                                                                                                                                                                                                              |
| `20261127153227_batch_task_availability_validation`   | **anwenden**                 | Ersetzt `private.prepare_task_identity_progress` (nur Funktion, keine Daten).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `20261127171744_snapshot_progress_sync_timing`        | **überspringen**             | Telemetrie: stündlicher Cron-Snapshot von `pg_stat_statements`. Verlangt Erweiterung ab Version 1.11 (`stats_since`) und beginnt mit `SET LOCAL lock_timeout`, das nur in einer Transaktion wirkt. Nichts davon wird gebraucht.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `20261128225316_capture_progress_sync_payload_timing` | **überspringen**             | Telemetrie: Tabelle mit Nutzlastgröße und Anfrage-ID je Sync und eine **Kopie** von `private.sync_user_game_mode_progress`. Verglichen mit `20261106155525` (bei uns die letzte Fassung) unterscheidet sich die Kopie nur um den Sammler; das Überspringen ändert das Sync-Verhalten nicht.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `20261129000744_admin_audit_retention`                | **überspringen**             | Täglicher Job `admin-audit-log-retention` (04:20 UTC), der **`admin_audit_log` älter als 90 Tage löscht**, plus Trigger und Rückfüllung des Cache-Purge-Merkers. Zur Laufzeit nicht nötig: `cache-meta` fällt ohne den Merker auf die Audit-Tabelle zurück (`tarkovCachePurge.ts`). Besitzerentscheidung: nicht anwenden. Die Datei enthält `BEGIN`/`COMMIT` (nicht mit `psql --single-transaction`).                                                                                                                                                                                                                                                                                                                                        |
| `20261130090000_fork_disable_profile_handle_renames`  | **anwenden (Fork, zuletzt)** | Unsere Migration: `revoke update (handle)` und `drop policy if exists "Rename own profile handle"` (idempotent; heilt auch eine Datenbank, die `20261121122524` komplett bekommen hat), dazu `profile_handles_fork_reserved` (`NOT VALID`): reserviert `stammtisch`, `tarkovstammtisch`, `admin`, `administrator`, `moderator`, `mod`, `support`, `staff` ohne Rücksicht auf Unterstriche und Endziffern sowie alles mit Präfix `stammtisch_`/`tarkov_stammtisch_`. Bestehende Handles bleiben unberührt, die Erstvergabe funktioniert weiter. pgTAP: `fork_profile_handles.test.sql` (nicht lokal ausgeführt); `profile_handles.test.sql` ist auf gesperrte Umbenennung angepasst.                                                          |

Prüfung nach dem Einspielen: `select count(*) from cron.job where jobname in ('api-request-activity-cleanup','snapshot-progress-sync-timing','prune-progress-sync-payload-timing','admin-audit-log-retention');` muss 0 liefern; `inactive-account-cleanup` bleibt abwesend (§8 FORK.md); `select has_column_privilege('authenticated','public.profile_handles','handle','UPDATE');` muss `false` liefern; `select to_regclass('private.api_request_activity');` muss `NULL` liefern. Regel 3 aus 7c bleibt: beim ersten Fehler abbrechen, nie Optionen, die Daten verwerfen.

### Schalter dieses Syncs (alle aus; FORK.md 3.19)

| Schalter (`app/utils/forkConfig.ts`)  | Aus bedeutet                                                                      | Serverseitig durchgesetzt                                                                              |
| ------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `SUPPORTER_UI_ENABLED=false`          | keine Supporter-Badges, keine Zahlungsoberfläche, kein Laden des Supporter-Status | Profil-API schlägt nie ein Badge nach; `/supporter` und `/api/stripe/*` bleiben 404                    |
| `API_ACTIVITY_ENABLED=false`          | kein Aktivitätspanel in den Token-Karten                                          | die Datenbank-Funktion existiert nicht (Migration übersprungen); der Client ruft sie nie auf           |
| `PROFILE_HANDLE_RENAME_ENABLED=false` | ein vergebenes Handle bleibt; erstes Vergeben geht                                | `grant update (handle)` und Policy aus Migration `20261121122524` werden nicht angewendet (Liste oben) |

### Prüfung nach dem Einspielen (zusätzlich zu 7c und FORK.md §8)

- [ ] `/api/tarkov/season-preview` antwortet 200 mit `provisional: true`; nach Entfernen der Datei im Release 503 (`no-store`)
- [ ] Der Planer unter `/resources/seasonal-modifiers` (Eintrag in der linken Leiste) zeigt "Vorläufig", Datum "noch nicht bekannt", gespeicherte Auswahl überlebt Neuladen und Gerätewechsel
- [ ] `/setup` ohne Anmeldung leitet auf `/login`; mit neuem Konto erscheint der Hinweis auf dem Dashboard erst, nachdem der Cloud-Stand geladen ist
- [ ] `ss -tnp` des App-Prozesses: keine Verbindung zu `raw.githubusercontent.com` (der alte Abruf ist nicht mehr im Pfad)
- [ ] Alte Releases im Katalogverzeichnis behalten ihre Dateien; nach dem vierten neuen Release fehlt die älteste samt Vorschau (Aufräumen unverändert)

### Offene Entscheidungen des Besitzers

- Handle-Umbenennung: aus, bis entschieden (Schalter plus Migrationsauslassung)
- Deep Link auf `/setup` ohne Sitzung: kommt nach der Anmeldung auf der Startseite an (kein Rücksprung); ein Rücksprung braucht eine Änderung am Handoff, die die Nonce-Prüfung nicht berühren darf

## 7e. Upstream-Sync 2026-12-26 (lokal vorbereitet, nichts gepusht)

**Stand:** App-Branch `sync/full-2026-12-26` (Basis `191f856d` = Produktion, Merge von Upstream `7d992147`, v1.94, 297 Commits). Nur lokal; **der Besitzer prüft, bevor irgendetwas gepusht, gemergt oder deployt wird.** Abweichungen und Schalter: FORK.md 3.23.

### Ein Release, eine Reihenfolge

1. **App-Branch pushen** (nach Freigabe).
2. **Overlay-Pin bewegen:** `scripts/producer/tracker.lock.json` im Overlay-Repo auf den gepushten Commit, Tests dort, dann nach 7c ausrollen und **einen** Produzentenlauf. Prüfen: das neue Release enthält `achievements`. Das Neutral-Overlay-Format ist unverändert. Die alte App ignoriert zusätzliche Kataloge; dass der neue Produzentenlauf sonst zur alten App passt, ist nicht geprüft, deshalb zuerst stammdev.
3. **Datenbank sichern**, dann die Migrationen nach der Liste unten in Dateireihenfolge, beim ersten Fehler abbrechen. Vorher feststellen, was aus 7d schon angewendet ist. **Die übersprungenen Dateien nie mitlaufen lassen**, auch nicht bei einem Neuaufbau.
4. **App:** Checkout, `pnpm install --frozen-lockfile` (lädt zwei Pakete als Tarball von github.com), Build (7c), Neustart. Danach FORK.md §8.
5. **Edge Functions:** die von uns eingesetzten (`team-*`, `token-create`, `_shared`-Teile dafür) haben sich im Verhalten nicht geändert, kein Neueinspielen nötig. `stripe-webhook` und `season-pass-discord-reconcile` **nicht** einspielen.
6. Rückweg: Checkout `191f856d` plus Neustart. **Einschränkung:** `20261208050237` sperrt Season-Schreibzugriffe in der Datenbank; die alte App kann danach keinen Season-Fortschritt mehr speichern (gewollt, Season 1 ist vorbei).

Umgebung: **keine neue Pflichtvariable**, Node `>=24.22.3` und pnpm `11.14.0` unverändert. Nicht setzen: `NUXT_MAP_AVAILABILITY_SERVICE_TOKEN`, `NUXT_PUBLIC_LEADERBOARD_BASE_URL`, `NUXT_PUBLIC_SEASON_PASS_ENABLED`, `NUXT_PUBLIC_RUNTIME_DIAGNOSTICS`, `NUXT_STRIPE_*`.

### Migrationen: Anwendungsliste (nichts davon wurde ausgeführt)

Quelle der Wahrheit: `supabase/fork-migration-plan.json`. Keine angewendete Migration schreibt gespeicherten Fortschritt um oder löscht ihn.

| Migration        | Entscheidung        | Inhalt                                                                                                       |
| ---------------- | ------------------- | ------------------------------------------------------------------------------------------------------------ |
| `20261130192659` | anwenden            | Historien-Prüfung ersetzt (nur Funktion)                                                                     |
| `20261130202845` | anwenden            | Spalte `progress_read_revision`, Trigger, `read_api_progress` (additiv)                                      |
| `20261203155438` | anwenden            | Lese-Projektion der Quest-IDs; View `prestige_run_history`, die die App liest                                |
| `20261203161847` | anwenden            | Quest-ID-Aliasse (Honest Review)                                                                             |
| `20261204015030` | **überspringen**    | Inaktivitäts-Löschung **nächtlich**; bricht ohne Job mit Fehler ab (`INTO STRICT`), mit Job löscht er Konten |
| `20261204020017` | **überspringen**    | **Löschrisiko:** verkürzt die Frist und ersetzt die Löschfunktionen für inaktive Konten                      |
| `20261204103728` | anwenden            | Quest-ID-Aliasse (PvE-Platzhalter)                                                                           |
| `20261204235523` | anwenden            | Ende Season 1 auf 2026-12-07 12:00 UTC                                                                       |
| `20261205180000` | anwenden            | `prestigeStartedAt` bleibt beim Bereinigen und Zusammenführen erhalten                                       |
| `20261206203627` | anwenden            | Annahme-Status von Aufgaben bleibt erhalten                                                                  |
| `20261208050237` | anwenden            | Season-Schreibzugriffe pausiert; Daten bleiben lesbar                                                        |
| `20261212060000` | anwenden            | Erfolge bleiben beim Bereinigen und Zusammenführen erhalten (nötig für die Erfolge-Seite)                    |
| `20261213222957` | anwenden            | Schnellere Historien-Prüfung (nur Funktionen)                                                                |
| `20261214005209` | **überspringen**    | Season Pass (Zahlungen, Discord-Jobs)                                                                        |
| `20261217093000` | **überspringen**    | Pass-Abdeckung und Weihnachts-Badge; braucht die Pass-Tabellen                                               |
| `20261219054000` | **überspringen**    | Pass-Preisdeckel; braucht die Pass-Tabellen                                                                  |
| `20261220001000` | **überspringen**    | Cron `operational-signals` (Betreiber-Telemetrie)                                                            |
| `20261220020000` | **überspringen**    | Gateway-Abrechnung für Upstreams externe API; ruft eine übersprungene Funktion auf                           |
| `20261220101000` | anwenden            | Tabelle `user_profile_appearance` (RLS Besitzer, Kaskade)                                                    |
| `20261221193000` | **überspringen**    | `authenticate_api_token` für das externe Gateway                                                             |
| `20261221210000` | **überspringen**    | `read_api_team_progress` für das externe Gateway                                                             |
| `20261226120000` | **anwenden (Fork)** | plant `inactive-account-cleanup` erneut aus (idempotent); pgTAP dafür gibt es nicht                          |

### Schalter dieses Syncs

| Schalter                     | Aus bedeutet                | Serverseitig durchgesetzt                             |
| ---------------------------- | --------------------------- | ----------------------------------------------------- |
| `LEADERBOARDS_ENABLED=false` | keine Leaderboards          | Seite zeigt 404 (HTTP 200), keine Snapshot-Adresse    |
| `SUPPORTER_UI_ENABLED=false` | zusätzlich kein Season Pass | `/api/admin/season-pass` 404, Pass-Migrationen fehlen |

### Prüfung nach dem Einspielen (zusätzlich zu 7c und FORK.md §8)

- [ ] `select count(*) from cron.job where jobname in ('inactive-account-cleanup','operational-signals');` liefert 0
- [ ] `select to_regclass('public.user_profile_appearance'), to_regclass('public.prestige_run_history');` beide nicht `NULL`
- [ ] Fortschritt speichern und neu laden (PvP, PvE); Season-Fortschritt ist lesbar, aber gesperrt
- [ ] Erfolge-Seite lädt (nach dem Produzentenlauf), `/api/tarkov/achievements` 200
- [ ] `/leaderboards` antwortet mit HTTP **200** (SPA-Hülle), erst die App zeigt die 404-Seite; im Browser prüfen, nicht mit `curl`. `/api/admin/season-pass` antwortet ohne Anmeldung 401, mit Anmeldung 404
- [ ] `curl -sI <Adresse>/sw.js | grep -i cache-control` zeigt `no-cache, no-store, must-revalidate` (auch hinter nginx und Cloudflare); `/manifest.webmanifest` zeigt `no-cache`
- [ ] `ss -tnp` des App-Prozesses: keine neuen Fremdziele
- [ ] App installieren (PWA), Login-Handoff danach einmal durchspielen

### Offene Entscheidungen des Besitzers

- Winter-Design ist standardmäßig an (Upstream); abschalten?
- Namensauflösung `account-names` (fragt tarkov.dev serverseitig) bleibt an?
- Handle-Umbenennung: weiter aus
- Gateway-Migrationen übersprungen: richtig, solange wir Upstreams externe API nicht betreiben
- `20261208050237` (Season-Schreibstopp) auf beiden Stacks anwenden

## 7f. Season 2 öffnen (erledigt 2026-12-26, Startzeit 2026-12-28)

**Stand:** Season 2 ist auf trackerdev und live offen (PR #22, `84257d3c`), mit den Upstream-Änderungen #1945, #1946 und #1947. Die Startzeit ist seit 2026-12-28 live (PR #23, `50f76430`). Der übrige Upstream-Stand folgt mit 7g.

Reihenfolge beim Öffnen (gilt auch für die nächste Season):

1. Backup der Datenbank (7c).
2. `20261226124000`: Season-Nummer 2, Start und Ende. Prüfen: `active_season_number()` liefert 2, `seasonal_tracking_open()` noch `false`.
3. Produzentenlauf. Prüfen, ob `https://json.tarkov.dev/pvp-season/season` schon Season 2 liefert.
4. `20261226125000`: Schreiben öffnen. **Nie vor Schritt 2**, sonst öffnet es Season 1 wieder.
5. App bauen und umschalten. Prüfen: Saison ist in der Seitenleiste wählbar, neuer Spielstand hat `season_number` 2, die Zeilen mit `season_number` 1 sind unverändert.

**Startzeit (Upstream #1953):** `ACTIVE_SEASON.startsAt` ist `2026-12-26T07:00:00.000Z`, der Beginn der Wartung für 1.4.0.0. Dazwischen konnte niemand Season spielen, deshalb fallen alle Season-1-Ereignisse weg und keine aus Season 2. Dazu gehört die Migration `20261226190000` (nur das Datum, nur eine Funktion): erst Backup und Migration, dann App bauen und umschalten. Prüfen: `active_season_starts_on()` liefert `2026-12-26`.

**Gotcha:** Solange `ACTIVE_SEASON.startsAt` `null` ist, lehnt die App datierte Saison-Importe ab (EFT-Logs, Tarkov.dev-Profil). Von Hand eintragen geht. Das `start` aus `pvp-season/season` nicht übernehmen: es liegt vor dem Ende von Season 1.

**Rückweg:** Startzeit: alten Checkout starten, die Migration darf bleiben. Ganze Season: `seasonal_tracking_open()` wieder auf `false` setzen, dann den alten Checkout starten. Die Season-Nummer bleibt auf 2.

## 7g. Upstream-Sync 2026-12-28 (auf trackerdev, live offen)

**Stand:** App-Branch `sync/full-2026-12-28` (Basis `5a0eab24`, Merge von Upstream `18ad6484`, 34 Commits, vier davon waren schon einzeln übernommen). Läuft auf trackerdev, die Migration ist dort angewendet. Live fehlt beides noch.

**Inhalt:** Kartenempfehlung, Kartenebenen und Orientierungspunkte, Extract- und Kultistenzeiten, The Lab als eine Karte, Squad-Gegenstände, neu gestaltete Saison-Modifikatoren mit Live-Werten, Season-2-Ende, einklappbare Händlerstufen, Änderungen beim ersten Laden bleiben erhalten. Dazu vom Fork: kein "Cloud-Sync" in der oberen Leiste und "Konto" statt "Cloud" in den deutschen Texten (FORK.md 3.13a), deutsche Modifikator-Texte (FORK.md 3.22).

**Reihenfolge beim Einspielen**

1. Datenbank sichern.
2. Migration `20261226204500_set_season_two_end.sql` (nur eine Funktion). Prüfen: `private.active_season_ends_at()` liefert `2027-06-30 09:00:00+00`. Nach `20261226124000`, nie davor.
3. App: Checkout, `pnpm install --frozen-lockfile` (neues Paket `polygon-clipping`), Build (7c), Neustart. Danach FORK.md §8.

**Keine neue Umgebungsvariable.** Der Overlay-Pin kann bleiben: der Code, den der Produzent benutzt, ist seit dem gepinnten Stand `7a890692` unverändert. Lokal mit unserem Overlay gebaut: 62 `seasonalPerks` mit deutschen Texten, die Karten liefern `hazards`, `switches`, `locks` und `raidDuration`.

**Zu wissen**

- Planer: FORK.md 3.18. Alte Auswahl und alte geteilte Links werden beim Lesen übersetzt.
- Boreas (Upstream #1924, Overlay-Änderung #610): unser Overlay veröffentlicht noch die alten Ziele und keinen Ersatz, also wird nichts verschoben oder gelöscht. Das passiert erst, wenn wir #610 ins Overlay übernehmen.
- Upstreams `.husky/pre-push` läuft jetzt auch bei uns (Fallow-Prüfung gegen `origin/main`).
- Der neue Workflow `lighthouse.yml` ist auf das Upstream-Repo beschränkt und läuft im Fork nicht.

**Rückweg:** Checkout `50f76430` (live) oder `5a0eab24` (trackerdev, gleicher Inhalt) plus Neustart. Die Migration darf bleiben (die alte App zeigt kein Ende an, die Datenbank sperrt erst ab dem 30. Juni 2027). Auswahlen, die inzwischen mit den neuen IDs gespeichert wurden, zeigt der alte Planer nicht an.

## 8. Bekannte offene Punkte

### Vor einem Produktivgang zwingend

| Punkt                                 | Warum                                                                                                                                                                                                                                                    |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`proxy_cache` für `/api/tarkov/*`** | **Nicht mehr Pflicht:** die Spieldaten kommen aus dem lokalen Verzeichnis, nicht zur Laufzeit von `json.tarkov.dev` (FORK.md §2.3).                                                                                                                      |
| **Produktions-Host**                  | entschieden: stammlive (dort läuft der Live-Tracker schon, Swap belegt, Build mit niedriger Priorität, §7c). Früher: stammlive ist zu knapp (1,7 GB wirklich frei, 4 GB Swap belegt, mysqld hält 9,8 GB). stammdev hat reichlich. Ggf. an #1000 koppeln. |
| **`wrangler.toml` `APP_URL`**         | ohne Wirkung auf node-server (FORK.md §7), entfällt                                                                                                                                                                                                      |
| **`OVERLAY_URL` auf unser Overlay**   | erledigt auf trackerdev (`file://`, §7c); auf live noch alte Kopie `overlay/overlay.json`                                                                                                                                                                |

### Funktionale Baustellen

| Punkt                                                    | Stand                                                                                                                                                                                                                                                                       |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`teams`-Realtime liefert an User-Tokens keine Events** | Isoliert bewiesen: `service_role` 3/3, User-Token (sogar der Owner) 0/3. Die Policy ruft `private.can_access_team()`; PostgREST liest die Zeile problemlos, Realtimes eigene RLS-Auswertung verwirft sie still. Betrifft Team-Metadaten, **nicht** den eigenen Fortschritt. |
| **Realtime-Subscribe-Race (~2 s)**                       | `SUBSCRIBED` kommt bevor Realtime an Postgres hängt. Mutationen im Fenster gehen verloren → Client muss nach `SUBSCRIBED` **aktiv nachladen**.                                                                                                                              |
| **`ProfileSharingCard` ausblenden**                      | bietet einen Teilen-Link an, der durch die Login-Pflicht für Ausgeloggte nicht mehr funktioniert                                                                                                                                                                            |
| **Analytics-Einwilligung**                               | der einzige Wiedereinstieg lag im ersetzten Footer (`useAnalyticsConsent().openPreferences()`) — ersatzlos weg                                                                                                                                                              |
| **Schema-Rückbau alter Tracker**                         | siehe 7b — eigener Schritt, Sicherung liegt bereit                                                                                                                                                                                                                          |
| **Migration der 338 Nutzer**                             | offen, ob/wie alter Fortschritt mitgenommen wird. Der Tracker hat Import-Wege (`useTarkovDevImport`, `useEftLogsImport`, Data-Backup).                                                                                                                                      |
| **#1294 Löschkonzept**                                   | Tracker-Seite fertig (§7c); die Hauptseite ruft den Endpunkt noch nicht auf                                                                                                                                                                                                 |

## 9. Rückgaben an Upstream

Wir leben von deren Arbeit. Was allgemein nützlich ist, geht als PR zurück — fair, und es senkt unsere Patch-Last.

- **PR #756** (offen): `teamId` wurde als beliebiger 1-64-Zeichen-String akzeptiert, obwohl die Spalte UUID ist → PostgREST-400 wurde zu einem **500**. Jetzt UUID-Validierung vor der Abfrage.
- Offene Kandidaten: die fehlenden Publication-Einträge, die `teams`-Realtime-Policy, der Geschwister-Regex in `app/composables/api/useEdgeFunctions.ts`.

**Nicht zurückgeben:** Branding, unser SSO, Supporter-Entfernung.

---

## 10. Wenn etwas kaputt ist

| Symptom                                                                            | Erste Vermutung                                                                                        |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `ERR_TOO_MANY_REDIRECTS`                                                           | nginx-Redirect nicht Cloudflare-bewusst (§5)                                                           |
| `502 Bad Gateway`                                                                  | App-Prozess tot oder auf falschem Port (muss 3101 sein)                                                |
| Seite lädt, aber keine Daten                                                       | CSP enthält die falsche Supabase-Adresse → Neubau nötig, nicht Neustart                                |
| 403 auf allen `/api/*`                                                             | `APP_URL`/`API_ALLOWED_HOSTS` stimmt nicht                                                             |
| Login geht nicht, alles sieht ok aus                                               | `NODE_ENV` ist nicht `production` → Offline-Stub                                                       |
| Quests plötzlich englisch                                                          | Overlay still verworfen: `$meta.version` fehlt, oder URL ist `http:`                                   |
| **Komplett leere Seite trotz HTTP 200**                                            | alter Prozess lebt noch, serviert HTML des alten Builds → PID über `ss -tlnp \| grep 3101` killen (§3) |
| **Overlay-Änderung im Browser nicht sichtbar, obwohl die App neu gestartet wurde** | **Zweiter Cache im Browser**, nicht der Server. Siehe unten.                                           |
| `Repository not found` beim Pull                                                   | Deploy-Key (§3)                                                                                        |
| Migration bricht bei `CREATE INDEX CONCURRENTLY`                                   | die `disable-transaction`-Datei (§4)                                                                   |

### Zwei Caches, nicht einer

Der 1-Stunden-Cache aus §7c ist der **Prozessspeicher der App** — der fällt beim Neustart. Davon
unabhängig legt der Client die Quest-Daten in **IndexedDB** ab: Datenbank `tarkov-tracker-cache`,
**TTL 12 Stunden** (`app/utils/tarkovCache.ts`, verwendet in `app/stores/useMetadata.ts`).

Ein Neustart hilft dagegen nicht, ein hartes Neuladen auch nicht (das leert nur den HTTP-Cache).

```
javascript:indexedDB.deleteDatabase('tarkov-tracker-cache');location.reload();
```

Als Lesezeichen ablegen — das ist der Entwicklungs-Weg. Einen Abschalt-Schalter gibt es nicht:
keine Env, keine Runtime-Config, kein Knopf. `forceRefresh` wird zwar durch den Store gereicht,
aber von keiner Komponente ausgelöst.

**Erst prüfen, welche Schicht klemmt**, bevor irgendwas neu gestartet wird:

```bash
ssh stammdev "curl -s 'http://127.0.0.1:3101/api/tarkov/tasks-objectives?lang=de' | grep -c '<deutscher Text>'"
```

Liefert das >0, ist der Server sauber und der Browser hält die alten Daten.

### Zwei Upstream-Fehler, bewusst NICHT lokal gepatcht

Beide in Dateien, die bei uns byte-identisch mit upstream sind — ein Patch wäre Kategorie C:

| Fehler                                                                                                                                                                                                                                           | Datei                             | Volatilität              | Stand                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- | ------------------------ | ------------------------ |
| Cache-Schlüssel enthält nur die handgepflegte Konstante `json-v3`, nichts aus den Daten → Overlay-Änderungen sind bis zu 12 h unsichtbar. Der Server schickt `X-Overlay-Version` + `X-Overlay-Sha256` bereits mit, der Client ignoriert sie.     | `app/stores/useMetadata.ts`       | 5 Commits / 66 Tage      | offen, Upstream-Kandidat |
| `taskRequirements[].task.name` wird nicht übersetzt — `adaptTaskRef` greift den Namen roh ab, an der Übersetzungsschicht vorbei. Reproduzierbar ohne Overlay: Teil 4 ist upstream deutsch, erscheint in der „Benötigt:"-Zeile trotzdem englisch. | `app/server/utils/tarkov-json.ts` | **10 Commits / 66 Tage** | offen, Upstream-Kandidat |

Entscheidung 2026-08-21: **nicht lokal patchen.** Der zweite sitzt in der volatilsten Datei des
Projekts; ein Eingriff dort brächte dauerhaft Merge-Konflikte für einen fremden Fehler.
