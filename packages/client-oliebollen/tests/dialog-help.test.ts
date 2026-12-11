// @vitest-environment jsdom
/**
 * "Hoe werkt het?" van de oliebollenactie (app/components/DialogHelp.vue).
 * Datum en ophaalplek uit het beheer: de uitvoering en de locatie.
 *
 * Nep: Vuetify (stubs uit packages/client/tests/helpers; de dialoog toont zijn
 * inhoud meteen).
 */
import { mount } from "@vue/test-utils";
import { mountOptions } from "../../client/tests/helpers/mount";
import { nuxtGlobals } from "../../client/tests/helpers/vue";
import DialogHelp from "../app/components/DialogHelp.vue";
import { Voorstelling } from "~/models";

const pakket = { id: "1", description: "1 zak oliebollen", prijs: 6 };
const bezorging = { id: "4", description: "Bezorging", prijs: 1 };

beforeEach(() => {
  nuxtGlobals();
});

/** de actie: afhalen op zaterdag 20 februari 2027 bij de kraam */
function actie(prijzen = [pakket, bezorging]) {
  return new Voorstelling({
    id: 1,
    title: "Oliebollenactie",
    locatie: "Bij de kraam voor Albert Heijn, Dorpsstraat 27, Diepenveen",
    prijzen,
    uitvoeringen: [{ id: 11, aanvang: new Date(2027, 1, 20, 9, 0), aantal_plaatsen: 9999, vrije_plaatsen: 9999 }],
  });
}

const tekst = (voorstelling: Voorstelling) =>
  mount(DialogHelp, { props: { voorstelling }, global: mountOptions() }).text();

describe("Oliebollen: hoe werkt het?", () => {
  it("noemt de afhaaldag en de ophaalplek uit het beheer", () => {
    const uitleg = tekst(actie());

    expect(uitleg).toContain("zaterdag 20 februari");
    expect(uitleg).toContain("Bij de kraam voor Albert Heijn, Dorpsstraat 27, Diepenveen");
  });

  it("noemt de vaste tijden voor ophalen en bezorgen", () => {
    const uitleg = tekst(actie());

    expect(uitleg).toContain("zaterdag 20 februari tussen 9.00 en 15.00 uur ophalen");
    expect(uitleg).toContain("zaterdag 20 februari tussen 10.00 en 16.00 uur bij jou thuis");
  });

  it("noemt de bezorgkosten uit het beheer", () => {
    // formatMoney zet een harde spatie na het euroteken
    expect(tekst(actie())).toMatch(/Bezorgkosten €\s1,00 per bestelling/);
  });

  it("zonder bezorgprijs geen uitleg over bezorgen", () => {
    expect(tekst(actie([pakket]))).not.toContain("Bezorgen");
  });

  it("gaat niet over kaarten", () => {
    expect(tekst(actie())).not.toMatch(/kaart/i);
  });
});
