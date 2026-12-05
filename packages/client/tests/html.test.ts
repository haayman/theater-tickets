// @vitest-environment jsdom
/**
 * HTML van buiten (beheerder, server, bezoeker) komt alleen via SanitizedHTML
 * in een v-html, of in een iframe zonder scripts (het voorbeeld van een mail).
 * Per plek: schadelijke HTML wordt opgeschoond, gewone opmaak blijft staan.
 *
 * Echt: SanitizedHTML (sanitize-html), de modellen en de componenten.
 * Nep: Vuetify (stubs) en useAPI (vaste antwoorden).
 */
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { nuxtGlobals } from "./helpers/vue";
import { mountOptions } from "./helpers/mount";
import { SanitizedHTML } from "~/types/SanitizedHTML";
import { Voorstelling } from "~/models";
import VoorstellingHeader from "~/components/voorstelling/VoorstellingHeader.vue";
import VoorstellingSummary from "~/components/voorstelling/VoorstellingSummary.vue";
import BeheerVoorstellingen from "~/pages/beheer/voorstelling/index.vue";
import Mail from "~/pages/beheer/mail.vue";

/** een plaatje dat bij het laden script uitvoert, en een los script */
const SCHADELIJK = `<b>Kerst</b><img src="x" onerror="alert(1)"><script>alert(2)</script>`;

/** sporen van uitvoerbare code in de getoonde HTML */
const uitvoerbaar = (w: VueWrapper) => w.html().match(/onerror|<script/g) ?? [];

let nuxt: ReturnType<typeof nuxtGlobals>;
let wrapper: VueWrapper | undefined;

beforeEach(() => {
  localStorage.clear();
  nuxt = nuxtGlobals();
});

afterEach(() => wrapper?.unmount());

async function mountPagina(pagina: unknown, props: Record<string, unknown> = {}) {
  wrapper = mount(pagina as never, { props: props as never, global: mountOptions() });
  await flushPromises();
  return wrapper;
}

const voorstellingData = {
  id: 1,
  title: "De Notenkraker",
  description: SCHADELIJK,
  locatie: SCHADELIJK,
  opmerkingen: SCHADELIJK,
};

describe("SanitizedHTML", () => {
  it("haalt scripts en event-attributen weg", () => {
    expect(SanitizedHTML.from(SCHADELIJK)).not.toMatch(/onerror|<script/);
  });

  it("laat gewone opmaak en links staan", () => {
    const html = `<p><b>Kerst</b> in <a href="https://example.org">de kerk</a></p>`;
    expect(SanitizedHTML.from(html)).toBe(html);
  });

  it("laat koppen, lijsten en relatieve links staan", () => {
    const html = `<h2>Let op</h2><ul><li><u>één</u></li></ul><a href="/reserveren/r1/betalen">betalen</a>`;
    expect(SanitizedHTML.from(html)).toBe(html);
  });

  it("laat plaatjes, formulieren en stijlen weg", () => {
    expect(SanitizedHTML.from(`<img src="x.png"><form><input></form><p style="color:red">tekst</p>`)).toBe(
      "<p>tekst</p>",
    );
  });

  it("weigert javascript:-links", () => {
    expect(SanitizedHTML.from(`<a href="javascript:alert(1)">klik</a>`)).toBe("<a>klik</a>");
  });
});

describe("HTML van de beheerder", () => {
  it("de kop van een voorstelling toont omschrijving, locatie en opmerkingen opgeschoond", async () => {
    const w = await mountPagina(VoorstellingHeader, { voorstelling: new Voorstelling(voorstellingData) });
    expect(uitvoerbaar(w)).toEqual([]);
    expect(w.findAll("b").map((b) => b.text())).toEqual(["Kerst", "Kerst", "Kerst"]); // opmaak blijft
  });

  it("de samenvatting van een voorstelling toont de omschrijving en locatie opgeschoond", async () => {
    const w = await mountPagina(VoorstellingSummary, { voorstelling: new Voorstelling(voorstellingData) });
    expect(uitvoerbaar(w)).toEqual([]);
    expect(w.find(".description b").text()).toBe("Kerst");
    expect(w.find(".locatie b").text()).toBe("Kerst");
  });

  it("het beheeroverzicht toont de omschrijving opgeschoond", async () => {
    nuxt.api.get.mockResolvedValue([voorstellingData]);
    const w = await mountPagina(BeheerVoorstellingen);
    expect(uitvoerbaar(w)).toEqual([]);
    expect(w.find(".voorstelling-row__description b").text()).toBe("Kerst");
  });
});

describe("HTML van de server", () => {
  it("het voorbeeld van een mail staat in een iframe waarin niets kan draaien (de naam vult een bezoeker zelf in)", async () => {
    const voorstelling = { id: 1, title: "Kerst", poster: "https://img.example/kerst.jpg" };
    nuxt.api.get.mockResolvedValue([{ id: 11, aanvang: "2030-02-01T19:00:00Z", gereserveerd: 1, voorstelling }]);
    nuxt.api.post.mockResolvedValue(`<p>Hallo ${SCHADELIJK}</p>`);
    const w = await mountPagina(Mail);
    await w.find(".mail-uitvoering input").setValue(true);
    await w.find("input[type=text], input:not([type])").setValue("Onderwerp");
    await w.find("form").trigger("submit");
    await flushPromises();

    const voorbeeld = w.find("iframe");
    expect(voorbeeld.attributes("srcdoc")).toContain("Hallo");
    // sandbox zonder allow-scripts: geen script en geen onerror
    expect(voorbeeld.attributes("sandbox")).toBeDefined();
    expect(voorbeeld.attributes("sandbox")).not.toContain("allow-scripts");
    // en niet als HTML in de pagina zelf (de editor heeft wel eigen plaatjes, zonder onerror)
    expect(w.find("img[onerror]").exists()).toBe(false);
  });
});
