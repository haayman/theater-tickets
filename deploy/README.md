# Deployment

Elke organisatie draait als een eigen set containers: API, client, MySQL, Redis en
een backup-container. Ze delen één image met alle organisaties erin
(`ghcr.io/haayman/theater-tickets`); `APP` in `.env` kiest welke er start. Waar een
organisatie draait maakt niet uit: elke server haalt de image zelf op.

```
merge naar master
  → GitHub Actions: lint, typecheck, tests, image bouwen
  → ghcr.io/haayman/theater-tickets:<commit> en :latest

op de server, wanneer jij wilt, per organisatie:
  ./update.sh
    → nieuwste image ophalen, compose.yaml, backup.sh en update.sh eruit halen
    → docker compose up --wait
    → mislukt? dan automatisch terug naar de vorige versie
```

Per organisatie een map op de server, bv. `/srv/tickets/semprecrescendo/`:

```
.env                  voor compose: APP, poort, databasewachtwoorden (geheim)
app.env               voor de API: Mollie, mail, JWT, adressen (geheim)
config/               optioneel: production.js en local.js voor de API
initdb/               eenmalig: export van de database
compose.yaml          ┐
backup.sh             ├ zet update.sh er neer, niet zelf wijzigen
update.sh             ┘
deploys.log           welke versie wanneer
```

De database en Redis zitten in een intern Docker-netwerk zonder internet en zijn
niet van buiten bereikbaar. Alleen de client luistert op `127.0.0.1:<CLIENT_PORT>`,
voor de reverse proxy op de host.

## Eenmalig: GitHub

**Image openbaar maken.** Na de eerste merge naar master staat het pakket
`theater-tickets` onder je GitHub-profiel → Packages. Zet onder *Package settings*
de zichtbaarheid op *Public*, zodat servers het zonder inloggen kunnen ophalen. Er
zitten geen geheimen in de image.

## Eenmalig: server

1. Docker met de compose-plugin.
2. Een gebruiker die de containers beheert, in de groep `docker`. Let op: lid van
   `docker` zijn staat gelijk aan root op die machine.
3. Per organisatie een map met `.env`, `app.env`, `config/` en `initdb/`:

   ```sh
   install -d -m 700 /srv/tickets/semprecrescendo
   cd /srv/tickets/semprecrescendo
   install -d -m 755 config initdb
   ```

   `.env`:

   ```sh
   APP=semprecrescendo
   CLIENT_PORT=4002            # per organisatie een andere poort
   DB_PASSWORD=…               # openssl rand -base64 32
   DB_ROOT_PASSWORD=…          # openssl rand -base64 32 (een ander)
   BACKUP_DIR=/mnt/backup/semprecrescendo   # map of mountpoint voor de dumps
   BACKUP_UID=1000             # eigenaar van de dumps (id -u van wie ze kopieert)
   BACKUP_GID=1000
   # BACKUP_TIME=03:00
   # BACKUP_KEEP_DAYS=14
   ```

   `IMAGE_TAG` zet `update.sh` er zelf in.

   `app.env`: alles uit `apps/<app>/.env.example`, **behalve** `DB_*`, `REDIS_*` en
   `API_PORT` (die zet compose). Zie
   `packages/api/config/custom-environment-variables.js` voor de namen.

   `config/`: instellingen die niet (handig) als variabele kunnen, bv. de mail, als
   `production.js` en/of `local.js`, zoals nu in `apps/<app>/api/config/`. De
   container leest ze uit `/config`. Volgorde, laatste wint: standaardwaarden <
   `production.js` < `local.js` < `app.env`. De bestanden moeten leesbaar zijn
   voor de container (`chmod 644`); zet geheimen liever in `app.env`.

4. Reverse proxy (nginx of wat er al draait) naar `http://127.0.0.1:<CLIENT_PORT>`.
   De client stuurt `/api` zelf door naar de API.

## De database vullen

Vóór de eerste start: zet een export van de huidige database in `initdb/`, of een
leeg schema voor een nieuwe organisatie.

### Overstappen: de huidige database meenemen

Op de machine met de huidige database:

```sh
deploy/export-database.sh <database> 01-<app>.sql.gz -u <gebruiker> -p
```

De export bevat tabellen, gegevens, triggers en de procedure. Zet hem op de server
in `initdb/`, **leesbaar voor MySQL in de container**:

```sh
install -m 644 01-semprecrescendo.sql.gz /srv/tickets/semprecrescendo/initdb/
```

MySQL laadt `initdb/` alleen bij de allereerste start (lege database). Controleer
na de eerste start (hieronder) of de gegevens er echt in staan: een onleesbaar
bestand geeft géén fout, maar een lege database.

```sh
docker compose exec mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" tickets -e "SELECT COUNT(*) FROM reserveringen"'
```

Daarna mag de export uit `initdb/` weg (er staan persoonsgegevens in).

### Nieuwe organisatie: leeg schema

```sh
deploy/schema-init.sh > initdb/01-schema.sql
```

## Eerste start

`update.sh` zit in de image; de eerste keer haal je het er met de hand uit, daarna
houdt het zichzelf bij:

```sh
cd /srv/tickets/semprecrescendo
docker run --rm --entrypoint cat ghcr.io/haayman/theater-tickets:latest /app/deploy/update.sh > update.sh
chmod +x update.sh
./update.sh
```

## Eerste beheerder

Een nieuwe organisatie heeft nog geen gebruikers, dus niemand kan inloggen. Maak een
beheerder aan; het commando drukt een link af waarmee die zelf een wachtwoord
instelt (er wordt niets gemaild):

```sh
cd /srv/tickets/semprecrescendo
docker compose exec api node /app/node_modules/@theater-tickets/api/dist/cli/create-admin.js \
  anna anna@voorbeeld.nl "Anna de Vries"
```

Geef de link alleen aan die persoon: wie hem heeft, kan het wachtwoord instellen.
Hetzelfde commando werkt ook als niemand meer kan inloggen.

## Dagelijks gebruik

Alles in de map van de organisatie, bv. `cd /srv/tickets/semprecrescendo`.

| Wat | Hoe |
|---|---|
| Nieuwste versie | `./update.sh` |
| Status | `./update.sh status` |
| Logs | `docker compose logs -f api` (of `client`, `mysql`, `backup`) |
| Terug naar een vorige versie | `./update.sh <commit>` (zie `deploys.log`) |
| Nu een backup | `docker compose exec backup bash /backup.sh now` |
| Herstarten | `docker compose restart api client` |

**Backups**: elke dag om `BACKUP_TIME` een `tickets-<datum-tijd>.sql.gz` in
`BACKUP_DIR`, ouder dan `BACKUP_KEEP_DAYS` dagen wordt opgeruimd. Alleen leesbaar
voor `BACKUP_UID`. Kopieer ze ook naar een andere plek: een backup op dezelfde
schijf helpt niet als die schijf stukgaat.

**Terugzetten van een backup** (overschrijft de huidige database):

```sh
docker compose stop api
gunzip -c /mnt/backup/semprecrescendo/tickets-….sql.gz \
  | docker compose exec -T mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" tickets'
docker compose start api
```

Een backup is ook bruikbaar als `initdb/` voor een nieuwe server.

## Goed om te weten

- De Node-versie staat op drie plekken: `.nvmrc`, `devEngines.runtime` in
  `package.json` en `NODE_VERSION` in het `Dockerfile`. Pas ze samen aan.
- Databasewijzigingen (nieuwe kolommen, triggers) gaan nog met de hand: er zijn geen
  migraties.
- Lokaal de image bouwen: `docker build -t ghcr.io/haayman/theater-tickets:test .`
