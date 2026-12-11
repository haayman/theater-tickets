// @vitest-environment jsdom
/**
 * Het reserveringsformulier (Reserveren.vue), met de echte onderdelen
 * (naam, uitvoeringen, tickets, overzicht).
 *
 * Echt: de componenten, de modellen en useAuth (geen inlog: een bezoeker).
 * Nep: Vuetify (stubs, een <v-form> is altijd geldig), useAPI (vaste
 * antwoorden per test), de router (houdt bij waarheen) en window.confirm.
 */
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { addDays } from "date-fns";
import { reactive } from "vue";
import { nuxtGlobals } from "./helpers/vue";
import { mountOptions } from "./helpers/mount";
import Reserveren from "~/components/Reserveren.vue";
import { Reservering, Voorstelling } from "~/models";
import { defaultTexts } from "~/utils/texts";

const volwassene = { id: "1", description: "volwassenen", prijs: 10 };
const kind = { id: "2", description: "kinderen", prijs: 5 };

let nuxt: ReturnType<typeof nuxtGlobals>;
let wrapper: VueWrapper | undefined;

beforeEach(() => {
  localStorage.clear();
  nuxt = nuxtGlobals();
});

afterEach(() => {
  wrapper?.unmount();
  vi.useRealTimers();
});

/** een voorstelling met één uitvoering over een maand, met `vrij` vrije plaatsen */
function voorstelling(vrij = 10) {
  return new Voorstelling({
    id: 1,
    title: "De Notenkraker",
    prijzen: [volwassene, kind],
    uitvoeringen: [{ id: 11, aanvang: addDays(new Date(), 30), aantal_plaatsen: 40, vrije_plaatsen: vrij }],
  });
}

/** zoals de pagina: reservering en voorstelling zijn reactief */
function mountReserveren(r = new Reservering(), v = voorstelling()) {
  const reservering = reactive(r) as Reservering;
  wrapper = mount(Reserveren, { props: { voorstelling: reactive(v), reservering }, global: mountOptions() });
  return { wrapper, reservering };
}

/** naam en e-mail invullen en `aantal` kaarten van de eerste prijs kiezen */
async function invullen(wrapper: VueWrapper, aantal = 2) {
  // het verborgen veld is de controle op het aantal kaarten
  const [naam, email] = wrapper.findAll(".v-text-field input:not([type=hidden])");
  await naam!.setValue("Anna");
  await email!.setValue("anna@mail.example");
  for (let klik = 0; klik < aantal; klik++) {
    await wrapper.find(".increment").trigger("click");
  }
}

const knop = (w: VueWrapper, tekst: string) => w.findAll("button").find((b) => b.text() === tekst)!;

describe("Reserveren: nieuwe reservering", () => {
  it("biedt elke prijs aan met 0 kaarten", () => {
    const { reservering } = mountReserveren();
    expect(reservering.tickets.map((t) => [t.prijs.description, t.aantal])).toEqual([
      ["volwassenen", 0],
      ["kinderen", 0],
    ]);
  });

  it("kiest de enige uitvoering vanzelf", () => {
    const { reservering } = mountReserveren();
    expect(reservering.uitvoering_id).toBe(11);
  });

  it("toont bezoekers de informatie over de voorstelling naast het bestelformulier", () => {
    const { wrapper } = mountReserveren();
    expect(wrapper.find(".voorstelling-info h1").text()).toBe("De Notenkraker");
  });

  it("toont ook ingelogde gebruikers de informatie over de voorstelling", () => {
    localStorage.setItem("user", JSON.stringify({ id: "u1", role: "speler", name: "Speler" }));
    const { wrapper } = mountReserveren();
    expect(wrapper.find(".voorstelling-info h1").text()).toBe("De Notenkraker");
  });

  it("vraagt bij één uitvoering niet om een datum te kiezen", () => {
    const { wrapper } = mountReserveren();
    const kopjes = wrapper.findAll(".tt-section-title").map((kopje) => kopje.text());
    expect(kopjes).toContain("Datum");
    expect(kopjes).not.toContain("Kies een datum");
  });

  it("vraagt om te betalen als er plaats genoeg is", async () => {
    const { wrapper } = mountReserveren();
    await invullen(wrapper);
    expect(wrapper.find("button[type=submit]").text()).toBe("Betalen");
  });

  it("verstuurt de reservering en gaat na verwerking naar de details", async () => {
    nuxt.api.post.mockResolvedValue({ id: "r1" });
    // de API meldt bij het nakijken: niets meer open (bv. alleen vrijkaartjes)
    nuxt.api.get.mockResolvedValue({ id: "r1", wachtlijst: false, openstaandBedrag: 0 });
    const { wrapper } = mountReserveren();
    await invullen(wrapper);

    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(nuxt.api.post).toHaveBeenCalledWith("/reservering", {
      naam: "Anna",
      email: "anna@mail.example",
      uitvoering: 11,
      tickets: [
        { prijs: { id: "1" }, aantal: 2 },
        { prijs: { id: "2" }, aantal: 0 },
      ],
      opmerking: "",
      opmerking_gebruiker: "",
      wachtlijst: false,
    });
    expect(nuxt.router.push).toHaveBeenCalledWith({ name: "reserveren-id-details", params: { id: "r1" } });
  });

  it("stuurt na versturen door naar de betaalpagina van Mollie", async () => {
    nuxt.api.post.mockResolvedValue({ id: "r1" });
    nuxt.api.get.mockResolvedValue({
      id: "r1",
      wachtlijst: false,
      openstaandBedrag: 20, // 2 × €10
      paymentUrl: "https://www.mollie.com/checkout/abc",
    });
    const { wrapper } = mountReserveren();
    await invullen(wrapper);

    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(nuxt.navigatedTo).toEqual(["https://www.mollie.com/checkout/abc"]);
  });

  describe("als de betaling nog niet klaar is", () => {
    /** de API meldt bij het nakijken: nog te betalen, maar (nog) geen betaallink */
    const nogNietKlaar = { id: "r1", wachtlijst: false, openstaandBedrag: 20 }; // 2 × €10
    const klaar = { ...nogNietKlaar, paymentUrl: "https://www.mollie.com/checkout/abc" };

    async function versturen() {
      nuxt.api.post.mockResolvedValue({ id: "r1" });
      nuxt.api.get.mockResolvedValue(nogNietKlaar);
      const { wrapper } = mountReserveren();
      await invullen(wrapper);
      await wrapper.find("form").trigger("submit");
      await flushPromises();
      return wrapper;
    }

    it("gaat naar Mollie zodra de server meldt dat de reservering is bijgewerkt", async () => {
      await versturen();
      nuxt.api.get.mockResolvedValue(klaar);
      nuxt.serverEvents.send({ type: "reservering", id: "r1" });
      await flushPromises();
      expect(nuxt.navigatedTo).toEqual(["https://www.mollie.com/checkout/abc"]);
    });

    it("pollt niet", async () => {
      vi.useFakeTimers();
      await versturen();
      const voor = nuxt.api.get.mock.calls.length;
      await vi.advanceTimersByTimeAsync(10_000);
      expect(nuxt.api.get.mock.calls.length).toBe(voor);
    });

    it("geeft na een minuut zonder betaallink een foutmelding", async () => {
      vi.useFakeTimers();
      const wrapper = await versturen();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(wrapper.text()).toContain("Het starten van de betaling duurt te lang");
      // en volgt de reservering niet meer (de algemene stroom van de uitvoeringen blijft)
      expect([...nuxt.serverEvents.open].map((source) => source.reservering)).not.toContain("r1");
    });
  });

  it("waarschuwt voor de wachtlijst als er te weinig plaatsen zijn", async () => {
    const { wrapper } = mountReserveren(new Reservering(), voorstelling(1));
    await invullen(wrapper, 2);
    expect(wrapper.text()).toContain("Er zijn onvoldoende plaatsen beschikbaar");
    expect(wrapper.find("button[type=submit]").text()).toBe("Opslaan");
  });

  it("toont de melding van de API als versturen mislukt", async () => {
    // zo gooit ofetch een fout: technische message, de tekst van de API in data
    nuxt.api.post.mockRejectedValue(
      Object.assign(new Error('[POST] "/api/reservering": 400 Bad Request'), {
        data: "email: is geen geldig e-mailadres",
        response: { status: 400 },
      }),
    );
    const { wrapper } = mountReserveren();
    await invullen(wrapper);

    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(wrapper.text()).toContain("email: is geen geldig e-mailadres");
    expect(wrapper.text()).not.toContain("400 Bad Request");
  });
});

// de WordPress-plugin linkt per speeldatum naar /voorstelling/<id>?uitvoering_id=<uitvoering>
describe("Reserveren: een datum uit de link", () => {
  /** een voorstelling met drie uitvoeringen: over een maand, over twee maanden en een voorbije */
  function drieUitvoeringen() {
    return new Voorstelling({
      id: 1,
      title: "De Notenkraker",
      prijzen: [volwassene],
      uitvoeringen: [
        { id: 11, aanvang: addDays(new Date(), 30), aantal_plaatsen: 40, vrije_plaatsen: 10 },
        { id: 12, aanvang: addDays(new Date(), 60), aantal_plaatsen: 40, vrije_plaatsen: 10 },
        { id: 13, aanvang: addDays(new Date(), -1), aantal_plaatsen: 40, vrije_plaatsen: 10 },
      ],
    });
  }

  /** het formulier geopend via een link met ?uitvoering_id=… */
  function viaLink(uitvoeringId: string, reservering = new Reservering()) {
    nuxt = nuxtGlobals({ route: { params: {}, query: { uitvoering_id: uitvoeringId }, name: "voorstelling-id" } });
    return mountReserveren(reservering, drieUitvoeringen());
  }

  it("een nieuwe reservering krijgt de datum uit de link", () => {
    const { reservering } = viaLink("12");
    expect(reservering.uitvoering_id).toBe(12);
  });

  it.each([
    { situatie: "een uitvoering van een andere voorstelling", uitvoeringId: "99" },
    { situatie: "een voorbije uitvoering", uitvoeringId: "13" },
  ])("met $situatie in de link is er nog geen datum gekozen", ({ uitvoeringId }) => {
    const { reservering } = viaLink(uitvoeringId);
    expect(reservering.uitvoering_id).toBeNull();
  });

  it("een bestaande reservering houdt haar eigen datum", () => {
    const bestaande = new Reservering({ id: "r1", uitvoering: { id: 11 } } as never);
    const { reservering } = viaLink("12", bestaande);
    expect(reservering.uitvoering_id).toBe(11);
  });
});

describe("Reserveren: annuleren", () => {
  /** een bestaande reservering met 2 kaarten */
  function bestaande(extra: Partial<Reservering> = {}) {
    return Object.assign(
      new Reservering({
        id: "r1",
        naam: "Anna",
        email: "anna@mail.example",
        uitvoering: { id: 11 },
        tickets: [{ prijs: volwassene, aantal: 2, aantalBetaald: 2 }],
      } as never),
      extra,
    );
  }

  it("vraagt eerst om bevestiging", async () => {
    vi.stubGlobal("confirm", () => false);
    const { wrapper } = mountReserveren(bestaande());
    await knop(wrapper, "Alle kaarten annuleren").trigger("click");
    expect(nuxt.api.del).not.toHaveBeenCalled();
  });

  it("een bezoeker gaat na annuleren naar 'geannuleerd' als er geld terugkomt", async () => {
    vi.stubGlobal("confirm", () => true);
    nuxt.api.del.mockResolvedValue({});
    const { wrapper } = mountReserveren(bestaande({ teruggeefbaar: true }));

    await knop(wrapper, "Alle kaarten annuleren").trigger("click");
    await flushPromises();

    expect(nuxt.api.del).toHaveBeenCalledWith("/reservering/r1");
    expect(nuxt.router.push).toHaveBeenCalledWith({ name: "geannuleerd" });
  });

  it("een bezoeker gaat na annuleren naar de details als de kaarten te koop gaan", async () => {
    vi.stubGlobal("confirm", () => true);
    nuxt.api.del.mockResolvedValue({});
    const { wrapper } = mountReserveren(bestaande({ teruggeefbaar: false }));

    await knop(wrapper, "Alle kaarten annuleren").trigger("click");
    await flushPromises();

    expect(nuxt.router.push).toHaveBeenCalledWith({ name: "reserveren-id-details", params: { id: "r1" } });
  });
});

// een Nuxt-laag (bv. de oliebollenactie) zet eigen teksten in app.config.ts
describe("Reserveren: teksten per organisatie", () => {
  it("de kop van een nieuwe bestelling komt uit de app-config", () => {
    vi.stubGlobal("useAppConfig", () => ({ texts: { ...defaultTexts, orderTitle: "Oliebollen bestellen" } }));

    const { wrapper } = mountReserveren();

    expect(wrapper.find("h2").text()).toBe("Oliebollen bestellen");
  });
});
