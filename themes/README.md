# Thema's

Een thema bevat alles wat per organisatie verschilt in uiterlijk: naam, logo,
kleuren, eigen opmaak en eventueel aangepaste mails. De app leest het thema bij het
opstarten uit de map `THEME_DIR`; in de container is dat `/theme`.

## Opbouw

```
themes/<naam>/
  theme.json        naam, logo, kleuren en lettertype (verplicht)
  public/           bestanden voor de browser, bereikbaar onder /theme/
    logo.png
    favicon.ico
    site.css        eigen opmaak van de site (optioneel)
  emails/           eigen mailtemplates en -opmaak (optioneel)
    css/site.css
    partials/footer.ejs
  .env.example      voorbeeld van de instellingen tijdens ontwikkelen
```

Alleen `theme.json` en de bestanden in `public/` zijn via de site bereikbaar.

## theme.json

```json
{
  "name": "Sempre Crescendo",
  "logo": "logo.png",
  "dark": false,
  "font": "Inter, \"Helvetica Neue\", Helvetica, Arial, sans-serif",
  "fontUrl": "https://fonts.googleapis.com/css2?family=Inter:wght@400;800&display=swap",
  "colors": {
    "background": "#eef1f5",
    "surface": "#ffffff",
    "on-background": "#1e2c48",
    "on-surface": "#1e2c48",
    "primary": "#2c4069",
    "secondary": "#8c6626",
    "heading": "#2c4069",
    "muted": "#7a5820",
    "border": "#e3e7ee",
    "button": "#8c6626",
    "on-button": "#ffffff"
  },
  "variables": { "high-emphasis-opacity": 1 }
}
```

| Veld | Betekenis |
|---|---|
| `name` | naam van de organisatie: titel van de site, alt-tekst van het logo |
| `logo` | bestand in `public/`; ook bovenaan de mails |
| `dark` | `true` voor een donkere site |
| `font` | lettertype voor de mails |
| `fontUrl` | optioneel: stylesheet van een eigen lettertype voor de site |
| `colors` | Vuetify-kleuren; in CSS beschikbaar als `rgb(var(--v-theme-<naam>))` |
| `variables` | optioneel: Vuetify-variabelen |

Naast de standaardkleuren van Vuetify gebruiken de site en de mails `heading`,
`muted`, `border`, `button` en `on-button`.

## site.css

Gewone CSS, geladen na de opmaak van de app. Gebruik de kleuren uit `theme.json`
via `rgb(var(--v-theme-primary))` en zet het lettertype van de site met
`--tt-font-body` en `--tt-font-heading`:

```css
:root {
  --tt-font-body: "Libre Franklin", Helvetica, Arial, sans-serif;
}

h1 {
  color: rgb(var(--v-theme-heading));
  text-transform: uppercase;
}
```

Plaatjes in `public/` verwijs je relatief: `url("achtergrond.jpg")`.

## Mails

De mails gebruiken de templates uit `packages/api/emails`. Een bestand met dezelfde
naam in `emails/` van het thema gaat voor, bijvoorbeeld `partials/footer.ejs` voor
een eigen voettekst of `css/site.css` voor extra opmaak. Zet in `emails/css/site.css`
geen CSS-variabelen: veel mailprogramma's ondersteunen ze niet.

## Een thema maken

Kopieer een bestaand thema en pas `theme.json`, de bestanden in `public/` en
eventueel `emails/` aan. Na een wijziging:

- site: direct zichtbaar na herladen;
- mails: herstart de API (`docker compose restart api`).
