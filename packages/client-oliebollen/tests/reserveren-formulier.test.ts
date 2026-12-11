// @vitest-environment jsdom
/**
 * Het bestelformulier van de oliebollenactie (app/components/reserveren/
 * ReserverenFormulier.vue), in de bestelpagina van packages/client
 * (Reserveren.vue), zoals Nuxt de laag samenvoegt.
 *
 * Echt: de componenten en modellen van packages/client en dit formulier.
 * Nep: Vuetify (stubs uit packages/client/tests/helpers: een <v-form> is altijd
 * geldig, keuzerondjes zijn <input type="radio"> met hun waarde), useAPI (vaste
 * antwoorden) en de router.
 *
 * De prijzen zoals in het beheer: drie pakketten en de bezorging (herkend aan
 * "bezorg" in de naam).
 */
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { addDays } from "date-fns";
import { reactive } from "vue";
import { mountOptions } from "../../client/tests/helpers/mount";
import { nuxtGlobals } from "../../client/tests/helpers/vue";
import ReserverenFormulier from "../app/components/reserveren/ReserverenFormulier.vue";
import TicketsCount from "../app/components/TicketsCount.vue";
import Reserveren from "~/components/Reserveren.vue";
import { Reservering, Voorstelling } from "~/models";

const eenZak = { id: "1", description: "1 zak oliebollen (7 stuks)", prijs: 6 };
const tweeZakken = { id: "2", description: "2 zakken oliebollen", prijs: 11 };
const drieZakken = { id: "3", description: "3 zakken oliebollen", prijs: 15 };
const bezorging = { id: "4", description: "Bezorging in Diepenveen", prijs: 1 };

let nuxt: ReturnType<typeof nuxtGlobals>;
let wrapper: VueWrapper | undefined;

beforeEach(() => {
  localStorage.clear();
  nuxt = nuxtGlobals();
});

afterEach(() => {
  wrapper?.unmount();
});

/** de oliebollenactie: één afhaaldag over een maand, met ruim voorraad */
function actie(prijzen = [eenZak, tweeZakken, drieZakken, bezorging]) {
  return new Voorstelling({
    id: 1,
    title: "Oliebollenactie",
    prijzen,
    uitvoeringen: [{ id: 11, aanvang: addDays(new Date(), 30), aantal_plaatsen: 9999, vrije_plaatsen: 9999 }],
  });
}

/** de bestelpagina, met dit formulier in plaats van dat van packages/client */
function mountBestellen(r = new Reservering(), voorstelling = actie()) {
  const reservering = reactive(r) as Reservering;
  const options = mountOptions();
  wrapper = mount(Reserveren, {
    props: { voorstelling: reactive(voorstelling), reservering },
    global: { ...options, components: { ...options.components, ReserverenFormulier, TicketsCount } },
  });
  return { wrapper, reservering };
}

/** het keuzerondje met deze waarde (prijs-id, of "true"/"false" voor bezorgen) */
const rondje = (w: VueWrapper, waarde: string) => w.find(`input.v-radio[value="${waarde}"]`);

/** per prijs het aantal in de bestelling */
const aantallen = (reservering: Reservering) =>
  Object.fromEntries(reservering.tickets.map((ticket) => [ticket.prijs.description, ticket.aantal]));

describe("Oliebollen bestellen: pakketten", () => {
  it("biedt elk pakket aan, maar niet de bezorging", () => {
    const { wrapper } = mountBestellen();

    expect(wrapper.findAll("input.v-radio").map((radio) => radio.attributes("value"))).toEqual(["1", "2", "3", "false", "true"]);
  });

  it("je kiest één pakket: een ander pakket kiezen vervangt het eerste", async () => {
    const { wrapper, reservering } = mountBestellen();

    await rondje(wrapper, "2").trigger("change");
    await rondje(wrapper, "3").trigger("change");

    expect(aantallen(reservering)).toEqual({
      [eenZak.description]: 0,
      [tweeZakken.description]: 0,
      [drieZakken.description]: 1,
      [bezorging.description]: 0,
    });
  });
});

describe("Oliebollen bestellen: ophalen of bezorgen", () => {
  it("bezorgen zet de bezorging in de bestelling en vraagt om een adres", async () => {
    const { wrapper, reservering } = mountBestellen();

    await rondje(wrapper, "true").trigger("change");

    expect(reservering.tickets.find((ticket) => ticket.prijs.id === bezorging.id)!.aantal).toBe(1);
    expect(wrapper.find("label.v-text-field").text()).toContain("Adres");
  });

  it("toch ophalen haalt de bezorging en het adres weg", async () => {
    const { wrapper, reservering } = mountBestellen();
    await rondje(wrapper, "true").trigger("change");
    reservering.opmerking_gebruiker = "Dorpsstraat 1";

    await rondje(wrapper, "false").trigger("change");

    expect(reservering.tickets.find((ticket) => ticket.prijs.id === bezorging.id)!.aantal).toBe(0);
    expect(reservering.opmerking_gebruiker).toBe("");
    expect(wrapper.text()).not.toContain("Adres");
  });

  // regressie: "ik haal het op" is false, en dat zag de controle als niet ingevuld
  it.each([
    { keuze: "ophalen", waarde: false },
    { keuze: "bezorgen", waarde: true },
  ])("$keuze is een geldige keuze", ({ waarde }) => {
    const { wrapper } = mountBestellen();
    const ophalenOfBezorgen = wrapper.findAllComponents({ name: "VRadioGroup" })[1]!;

    const meldingen = (ophalenOfBezorgen.props("rules") as ((value: unknown) => true | string)[]).map((rule) => rule(waarde));

    expect(meldingen.every((melding) => melding === true)).toBe(true);
  });

  it("nog niets gekozen bij ophalen of bezorgen: een melding", () => {
    const { wrapper } = mountBestellen();
    const ophalenOfBezorgen = wrapper.findAllComponents({ name: "VRadioGroup" })[1]!;

    const meldingen = (ophalenOfBezorgen.props("rules") as ((value: unknown) => true | string)[]).map((rule) => rule(null));

    expect(meldingen).toContain("Kies ophalen of bezorgen");
  });

  it("zonder bezorgprijs in het beheer: alleen de pakketten", () => {
    const { wrapper } = mountBestellen(new Reservering(), actie([eenZak, tweeZakken]));

    expect(wrapper.findAll("input.v-radio").map((radio) => radio.attributes("value"))).toEqual(["1", "2"]);
    expect(wrapper.text()).not.toContain("Ophalen of bezorgen");
  });
});

describe("Oliebollen bestellen: het overzicht onderin", () => {
  it("noemt het gekozen pakket en de bezorging, geen kaarten", async () => {
    const { wrapper } = mountBestellen();

    await rondje(wrapper, "2").trigger("change");
    await rondje(wrapper, "true").trigger("change");

    const overzicht = wrapper.find(".overzicht").text();
    expect(overzicht).toContain(tweeZakken.description);
    expect(overzicht).toContain(bezorging.description);
    expect(overzicht).not.toMatch(/kaart/i);
  });

  it("nog niets gekozen: dat staat er", () => {
    const { wrapper } = mountBestellen();

    expect(wrapper.find(".overzicht").text()).toContain("Nog niets gekozen");
  });
});

describe("Oliebollen bestellen: versturen", () => {
  it("stuurt het pakket, de bezorging en het adres naar de API", async () => {
    nuxt.api.post.mockResolvedValue({ id: "r1" });
    nuxt.api.get.mockResolvedValue({ id: "r1", wachtlijst: false, openstaandBedrag: 0 });
    const { wrapper } = mountBestellen();
    const [naam, email] = wrapper.findAll(".reserveren-naam input");
    await naam!.setValue("Anna");
    await email!.setValue("anna@mail.example");
    await rondje(wrapper, "2").trigger("change");
    await rondje(wrapper, "true").trigger("change");
    await wrapper.find("label.v-text-field:not(.reserveren-naam *) input").setValue("Dorpsstraat 1, Diepenveen");

    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(nuxt.api.post).toHaveBeenCalledWith(
      "/reservering",
      expect.objectContaining({
        naam: "Anna",
        email: "anna@mail.example",
        uitvoering: 11,
        tickets: [
          { prijs: { id: "1" }, aantal: 0 },
          { prijs: { id: "2" }, aantal: 1 },
          { prijs: { id: "3" }, aantal: 0 },
          { prijs: { id: "4" }, aantal: 1 },
        ],
        opmerking_gebruiker: "Dorpsstraat 1, Diepenveen",
      }),
    );
  });
});

describe("Oliebollen bestellen: een bestaande bestelling wijzigen", () => {
  /** eerder besteld: 3 zakken, laten bezorgen */
  function bestaande() {
    return new Reservering({
      id: "r1",
      naam: "Anna",
      email: "anna@mail.example",
      uitvoering: { id: 11 },
      opmerking_gebruiker: "Dorpsstraat 1",
      tickets: [
        { prijs: drieZakken, aantal: 1 },
        { prijs: bezorging, aantal: 1 },
      ],
    } as never);
  }

  it("toont wat er besteld was", () => {
    const { wrapper } = mountBestellen(bestaande());

    expect((rondje(wrapper, "3").element as HTMLInputElement).checked).toBe(true);
    expect((rondje(wrapper, "true").element as HTMLInputElement).checked).toBe(true);
    expect(wrapper.text()).toContain("Adres");
  });
});
