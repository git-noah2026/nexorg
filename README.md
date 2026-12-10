# NEXORG by Andrerer – persönliche Finanzplanung

Die **Finanzplanung** der NEX-Familie (NEXCOUNT = Buchhaltung, NEXLOGISTIC = Lager, NEXpay = Kassa, NEXDEPT = Schulden):
Was kommt jeden Monat herein, was geht fix weg, wie viel bleibt fürs Leben und fürs Sparen –
und wie sieht mein Konto in einem Jahr aus?

Teil der NEX-Familie – **ein Andrerer-Konto für alle Apps**. Wie NEXDEPT ist NEXORG **persönlich**:
keine Firma, kein Team – jede Person sieht nur ihre eigene Planung.

## Funktionen

| Bereich        | Was es kann |
|----------------|-------------|
| **Übersicht**  | Ø Einnahmen, Ø Fixkosten, Budgets + Sparraten und **frei verfügbar pro Monat**; Balken „Wohin dein Einkommen geht“; Kontostand-Prognose für 12 Monate; was diesen Monat fällig ist; Budget- und Sparziel-Stand; Warnungen (überzogenes Budget, Konto rutscht ins Minus, mehr verplant als verdient); Startcheckliste für neue Konten |
| **Fixposten**  | Regelmäßige Einnahmen und Ausgaben – monatlich, alle 2 Monate, vierteljährlich, halbjährlich, jährlich – mit erstem/letztem Monat, Tag der Abbuchung und Kategorie. Jährliche Posten fließen anteilig in den Monatsschnitt ein (13./14. Gehalt, Versicherungen, Klimaticket …). **Einmal-Posten** (Urlaub, Steuer-Nachzahlung, Bonus) wirken nur in der Prognose. Vorschläge für den Start (Österreich) |
| **Budget**     | Monatsbudget je Kategorie, Ausgaben erfassen, Plan/Ist je Monat (blättern), Rest pro Tag, Verlauf der letzten 6 Monate, Ø der letzten 3 Monate |
| **Sparziele**  | Zielbetrag, Zieldatum und/oder feste Sparrate; NEXORG rechnet die **nötige Rate pro Monat** und wann das Ziel erreicht ist. Einzahlen, entnehmen, „Monatsrate einzahlen“ mit einem Klick |
| **Prognose**   | Kontostand am Monatsende für 12 / 24 / 36 Monate aus aktuellem Kontostand, Fixposten, Einmal-Posten, Budgets und Sparraten – als Diagramm (mit Hover und Pfeiltasten) und Tabelle Monat für Monat; tiefster Stand, erster Minus-Monat; CSV-Export |
| **Konto**      | Name, E-Mail, Passwort, Hell/Dunkel, CSV-Export (Fixposten, Ausgaben, Prognose) |

Live-Updates zwischen allen Geräten über Supabase Realtime, installierbar als App (PWA).

**Korrekt rechnen:** Beträge werden in Cent (ganze Zahlen) gespeichert und gerechnet.

### So rechnet die Prognose

- Start ist der eingetragene **Kontostand mit Datum**. Im ersten Monat zählen nur Fixposten, deren Tag nach dem
  Stichtag liegt (ohne Tag = Monatsanfang, also schon gebucht), vom Budget nur der noch nicht ausgegebene Rest
  und von den Sparraten nur, was in dem Monat noch nicht eingezahlt wurde.
- Danach je Monat: + Einnahmen − Fixkosten − volles Budget − Sparraten. Sparraten enden, sobald ein Ziel voll ist.
- **Sparrate automatisch:** (Zielbetrag − Erspartes zu Monatsbeginn) ÷ Monate bis zum Zieldatum (inkl. laufendem Monat).
  Ein „Schon gespart“-Startbetrag zählt nicht als Monatsrate.

## Technik

| Teil          | Dienst |
|---------------|--------|
| Anmeldung     | **Supabase Auth** – dasselbe Projekt wie die anderen NEX-Apps (`xrzovtfaqthaxucaoale`) |
| Datenbank     | **Supabase Postgres**, Tabelle `no_records` mit Row Level Security (`supabase/migrations/`) |
| Live-Updates  | **Supabase Realtime** auf `no_records` |
| Oberfläche    | **Cloudflare Workers** (statische Dateien aus `public/`), aus GitHub veröffentlicht |

### Datenmodell

`no_records (user_id, collection, id, data, deleted)` – Zugriff nur auf Zeilen mit `user_id = auth.uid()`; gelöscht wird weich.

| Sammlung   | Inhalt |
|------------|--------|
| `items`    | `{ kind: 'in' \| 'out', name, category, amount (Cent), every: 0\|1\|2\|3\|6\|12 (0 = einmalig), start: 'JJJJ-MM', end, day, note }` |
| `budgets`  | `{ name, amount (Cent pro Monat), note }` |
| `expenses` | `{ budget (ID), date, amount (Cent), note }` |
| `goals`    | `{ name, target (Cent), due: 'JJJJ-MM', rate (Cent, 0 = automatisch), note, deposits: [{ id, date, amount (Cent, Entnahme negativ), note, start? }] }` |
| `settings` | `plan`: `{ balance (Cent, darf negativ sein), balanceDate, horizon: 12 \| 24 \| 36 }` |

## GitHub ⇄ Cloudflare ⇄ Supabase

```
git push (main)
   ├─ .github/workflows/deploy.yml    → prüft die Skripte, veröffentlicht zu Cloudflare → https://nexorg.andrerer.org
   └─ .github/workflows/supabase.yml  → spielt neue Dateien aus supabase/migrations/ in Supabase ein
```

Wie die anderen NEX-Apps führt NEXORG ein eigenes Migrationsprotokoll (`nexorg_meta.migrations`,
[`scripts/migrate.mjs`](scripts/migrate.mjs)), damit sich die Apps im gemeinsamen Supabase-Projekt nicht in die Quere kommen.

### Einmalige Einrichtung

1. **Secrets** im Repo: `SUPABASE_ACCESS_TOKEN`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` (wie bei den anderen NEX-Apps).
   Danach **Actions → „Supabase-Datenbank“ → Run workflow** – oder `supabase/migrations/20261210100000_nexorg_init.sql`
   einmal im Supabase **SQL Editor** ausführen (wiederholbar).
2. **Domain:** `wrangler.jsonc` legt `nexorg.andrerer.org` beim ersten Deploy als Custom Domain an.
3. **Supabase → Authentication → URL Configuration → Redirect URLs:** `https://nexorg.andrerer.org/**` ergänzen.
4. [`public/config.js`](public/config.js) enthält *Project URL* und *Publishable key* (öffentlich gedacht).
   Niemals den `secret`/`service_role` Key ins Repo schreiben!

## Lokal entwickeln

```bash
npm install
npm run dev                                  # http://localhost:8795
SUPABASE_ACCESS_TOKEN=… npm run migrate      # Migrationen von lokal aus einspielen
```

Neue Datenbank-Änderung: neue Datei `supabase/migrations/<JJJJMMTThhmmss>_<name>.sql` anlegen und pushen –
bestehende Migrationen nie nachträglich ändern.
