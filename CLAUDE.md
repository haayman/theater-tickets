# theater-tickets

pnpm-monorepo: `packages/api` (NestJS + MikroORM + BullMQ), `packages/client`
(Nuxt), en per organisatie een thema in `themes/<naam>` (theme.json, public/,
emails/), dat de app bij het opstarten leest via `THEME_DIR`.

## Afspraken

- **Namen in het Engels**: functies, methods, klassen, variabelen, types,
  modules en bestanden. **Nederlands**: commentaar, testbeschrijvingen
  (`describe`/`it`) en teksten voor gebruikers. Domeinentiteiten
  (`Reservering`, `Uitvoering`, `Voorstelling`, …) houden hun Nederlandse naam.
- **Geen variabelenamen van één letter**, ook niet in arrow functions
  (`(change) => change.type`, niet `(c) => c.type`).
- **Props met standaardwaarden** via destructuring, nooit `withDefaults`:
  `const { label, minHeight = "4em" } = defineProps<{ label: string; minHeight?: string }>()`.
- **Tests**: zie de skill `.claude/skills/tests-schrijven/SKILL.md` (commando's,
  werkwijze, regressietest eerst bij een bugfix).
- **Commits**: geen `Co-Authored-By`-regel of andere AI-attributie in commits of
  PR-beschrijvingen. Alleen committen of pushen als daarom gevraagd is.
- **Geheimen** (JWT-sleutel, wachtwoorden, Mollie-sleutels) staan in de
  `.env` van de app, nooit in git.
- Node-versie uit `.nvmrc`; Docker soms alleen via `sg docker -c '<commando>'`.
