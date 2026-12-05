// @vitest-environment jsdom
/**
 * Toegankelijkheid van de belangrijkste pagina's en componenten, met axe-core
 * (zie helpers/axe.ts: namen, labels, rollen, koppen; geen kleurcontrast).
 *
 * Echt: de componenten en pagina's, de modellen.
 * Nep: Vuetify (stubs), useAPI (vaste antwoorden) en de router.
 * De componenten staan in het document (attachTo): axe kijkt naar de pagina.
 */
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { addDays } from "date-fns";
import { axeViolations } from "./helpers/axe";
import { nuxtGlobals } from "./helpers/vue";
import { mountOptions } from "./helpers/mount";
import NavBar from "~/components/NavBar.vue";
import RichTextEditor from "~/components/RichTextEditor.vue";
import VoorstellingList from "~/components/voorstelling/VoorstellingList.vue";
import VoorstellingPagina from "~/pages/voorstelling/[id].vue";
import Login from "~/pages/login.vue";
import Gebruikers from "~/pages/beheer/gebruiker/index.vue";
import { Voorstelling } from "~/models";

let nuxt: ReturnType<typeof nuxtGlobals>;
let wrapper: VueWrapper | undefined;

beforeEach(() => {
  localStorage.clear();
  nuxt = nuxtGlobals({ route: { params: { id: "1" }, query: {} } });
});

afterEach(() => {
  wrapper?.unmount();
  document.body.innerHTML = "";
});

const binnenkort = addDays(new Date(), 30);

/** een voorstelling met twee uitvoeringen (dus keuzerondjes), een locatie met link en twee prijzen */
const voorstellingData = {
  id: 1,
  title: "De Notenkraker",
  description: "<p>Kerstvoorstelling</p>",
  locatie: '<p><a href="https://schouwburg.example">Schouwburg</a></p>',
  poster: "https://img.example/notenkraker.jpg",
  prijzen: [
    { id: "1", description: "volwassenen", prijs: 10 },
    { id: "2", description: "kinderen", prijs: 5 },
  ],
  uitvoeringen: [
    { id: 11, aanvang: binnenkort, aantal_plaatsen: 40, vrije_plaatsen: 0, wachtlijst: 2 },
    { id: 12, aanvang: addDays(binnenkort, 1), aantal_plaatsen: 40, vrije_plaatsen: 5 },
  ],
};

const inloggen = (role: string) =>
  localStorage.setItem("user", JSON.stringify({ id: "u1", role, name: "Beheerder" }));

async function mountInDocument(component: unknown, props: Record<string, unknown> = {}) {
  wrapper = mount(component as never, { props: props as never, global: mountOptions(), attachTo: document.body });
  await flushPromises();
  return wrapper;
}

describe("toegankelijkheid: bezoekers", () => {
  it("de lijst met voorstellingen", async () => {
    const w = await mountInDocument(VoorstellingList, { voorstellingen: [new Voorstelling(voorstellingData)] });
    expect(await axeViolations(w)).toEqual([]);
  });

  it("de pagina van een voorstelling met het bestelformulier", async () => {
    nuxt.api.get.mockResolvedValue(voorstellingData);
    const w = await mountInDocument(VoorstellingPagina);
    expect(w.text()).toContain("volwassenen"); // het formulier staat er echt
    expect(await axeViolations(w)).toEqual([]);
  });

  it("inloggen", async () => {
    const w = await mountInDocument(Login);
    expect(await axeViolations(w)).toEqual([]);
  });

  it("de navigatie voor een bezoeker", async () => {
    const w = await mountInDocument(NavBar);
    expect(await axeViolations(w)).toEqual([]);
  });
});

describe("toegankelijkheid: beheer", () => {
  it("de navigatie voor een beheerder", async () => {
    inloggen("admin");
    const w = await mountInDocument(NavBar);
    expect(await axeViolations(w)).toEqual([]);
  });

  it("de lijst met gebruikers (knoppen met alleen een pictogram)", async () => {
    inloggen("admin");
    nuxt.api.get.mockResolvedValue([
      { id: "u1", name: "Beheerder", username: "beheer", email: "beheer@mail.example", role: "admin" },
      { id: "u2", name: "Anna de Vries", username: "anna", email: "anna@mail.example", role: "speler" },
    ]);
    const w = await mountInDocument(Gebruikers);
    expect(w.text()).toContain("Anna de Vries");
    expect(await axeViolations(w)).toEqual([]);
  });

  it("de editor voor tekst met opmaak", async () => {
    const w = await mountInDocument(RichTextEditor, { modelValue: "<p>Tekst</p>", label: "Omschrijving" });
    expect(await axeViolations(w)).toEqual([]);
  });
});
