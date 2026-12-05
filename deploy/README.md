# Beheer op de server

Naslag voor een geïnstalleerde organisatie. De installatie staat in de
[README](../README.md#installatie-op-een-server).

## Bestanden

Per organisatie één map, bijvoorbeeld `/srv/tickets/semprecrescendo/`:

| Bestand | Inhoud | Beheerd door |
|---|---|---|
| `.env` | instellingen voor Docker Compose: app, poort, databasewachtwoorden | beheerder |
| `app.env` | instellingen voor de API: Mollie, mail, JWT-sleutel, adressen | beheerder |
| `config/` | optioneel `production.js` en `local.js` voor de API | beheerder |
| `initdb/` | database voor de eerste start | beheerder, eenmalig |
| `update.sh` | versie ophalen en starten | `update.sh` |
| `compose.yaml`, `backup.sh` | containers en backup | `update.sh` (niet wijzigen) |
| `deploys.log` | gestarte versies met datum | `update.sh` |

`update.sh` haalt `compose.yaml`, `backup.sh` en zichzelf bij elke update uit de
image, zodat ze altijd bij de draaiende versie passen.

## Instellingen

De API leest zijn instellingen in deze volgorde; een latere bron wint:

1. standaardwaarden in de image
2. `config/production.js`
3. `config/local.js`
4. variabelen uit `app.env`

De namen van de variabelen staan in
`packages/api/config/custom-environment-variables.js`. De bestanden in `config/`
moeten leesbaar zijn voor de container (`chmod 644`); zet geheimen daarom in
`app.env`.

Na een wijziging: `docker compose up -d --force-recreate api`.

## Dagelijks gebruik

Voer de commando's uit in de map van de organisatie.

| Taak | Commando |
|---|---|
| Nieuwste versie installeren | `./update.sh` |
| Draaiende versie tonen | `./update.sh status` |
| Bepaalde versie installeren | `./update.sh <commit>` (zie `deploys.log`) |
| Logs bekijken | `docker compose logs -f api` (of `client`, `mysql`, `backup`) |
| Herstarten | `docker compose restart api client` |
| Direct een backup maken | `docker compose exec backup bash /backup.sh now` |

`update.sh` wacht na het starten tot API en client gezond zijn. Lukt dat niet binnen
vijf minuten, dan zet het de vorige versie terug en stopt het met een foutmelding.

## Backups

De backup-container maakt elke dag om `BACKUP_TIME` (standaard 03:00) een dump
`tickets-<datum-tijd>.sql.gz` in `BACKUP_DIR`. Dumps ouder dan `BACKUP_KEEP_DAYS`
(standaard 14) worden verwijderd. De bestanden zijn alleen leesbaar voor
`BACKUP_UID`.

Kopieer de dumps regelmatig naar een andere machine.

### Terugzetten

Dit overschrijft de huidige database.

```sh
docker compose stop api
gunzip -c /mnt/backup/semprecrescendo/tickets-….sql.gz \
  | docker compose exec -T mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" tickets'
docker compose start api
```

Een dump werkt ook als bestand in `initdb/` om de organisatie op een andere server te
installeren.

## Scripts in deze map

| Script | Waar | Doel |
|---|---|---|
| `update.sh` | server | versie ophalen en starten |
| `backup.sh` | backup-container | dagelijkse dump |
| `compose.yaml` | server | definitie van de containers |
| `export-database.sh` | machine met de database | bestaande database exporteren voor `initdb/` |
| `schema-init.sh` | checkout van de repository | lege database voor `initdb/` |

## Aandachtspunten

- Er zijn geen databasemigraties. Schemawijzigingen voer je met de hand uit op elke
  server.
- De Node-versie staat in `.nvmrc`, in `devEngines.runtime` van `package.json` en als
  `NODE_VERSION` in het `Dockerfile`. Houd ze gelijk.
- De image lokaal bouwen: `docker build -t ghcr.io/haayman/theater-tickets:test .`
