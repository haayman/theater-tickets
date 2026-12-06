// @vitest-environment jsdom
/**
 * Overige weergaven: navigatie, voorstellingen en uitvoeringen, meldingen,
 * de doorstuurpagina's en de Vuetify-plugin.
 *
 * Echt: de componenten, pagina's, modellen, useAuth en de meldingenbus.
 * Nep: Vuetify (stubs), useAPI (vaste antwoorden) en de router.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Mock } from "vitest";
import { defineComponent, onMounted as vueOnMounted } from "vue";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { addDays, subDays } from "date-fns";
import { nuxtGlobals } from "./helpers/vue";
import { mountOptions } from "./helpers/mount";
import NavBar from "~/components/NavBar.vue";
import VoorstellingList from "~/components/voorstelling/VoorstellingList.vue";
import VoorstellingSummary from "~/components/voorstelling/VoorstellingSummary.vue";
import UitvoeringStatus from "~/components/UitvoeringStatus.vue";
import Uitvoeringen from "~/components/Uitvoeringen.vue";
import ExpandableText from "~/components/ExpandableText.vue";
import { SanitizedHTML } from "~/types/SanitizedHTML";
import { formatDate } from "~/utils/filters";
import UitvoeringenList from "~/components/beheer/UitvoeringenList.vue";
import NotifcationRenderer from "~/components/NotifcationRenderer.vue";
import DefaultLayout from "~/layouts/default.vue";
import App from "~/app.vue";
import VoorstellingPoster from "~/components/voorstelling/VoorstellingPoster.vue";
import { ApiUnreachableError } from "~/utils/apiError";
import Start from "~/pages/index.vue";
import VoorstellingPagina from "~/pages/voorstelling/[id].vue";
import ReserveringWijzigen from "~/pages/reserveren/[id]/index.vue";
import ReserverenStart from "~/pages/reserveren/index.vue";
import Geslaagd from "~/pages/reserveren/[id]/geslaagd.vue";
import Mislukt from "~/pages/reserveren/[id]/mislukt.vue";
import NietGevonden from "~/pages/not-found.vue";
import BeheerReserveringen from "~/pages/beheer/reserveringen.vue";
import BeheerVoorstellingen from "~/pages/beheer/voorstelling/index.vue";
import BeheerVoorstellingNieuw from "~/pages/beheer/voorstelling/create.vue";
import BeheerVoorstellingWijzigen from "~/pages/beheer/voorstelling/[id].vue";
import Queues from "~/pages/beheer/queues.vue";
import { Uitvoering, Voorstelling } from "~/models";
import { useNotifyBus } from "~/composables/useNotifyBus";
import { useSiteTheme } from "~/composables/useSiteTheme";

let nuxt: ReturnType<typeof nuxtGlobals>;
let wrapper: VueWrapper | undefined;

beforeEach(() => {
  localStorage.clear();
  nuxt = nuxtGlobals({ route: { params: { id: "r1" }, query: {} } });
});

afterEach(() => {
  wrapper?.unmount();
  vi.useRealTimers();
});

const inloggen = (role: string, name = "Beheerder") =>
  localStorage.setItem("user", JSON.stringify({ id: "u1", role, name }));

async function mountPagina(pagina: unknown, props: Record<string, unknown> = {}, options = mountOptions()) {
  wrapper = mount(pagina as never, { props: props as never, global: options });
  await flushPromises();
  return wrapper;
}

const binnenkort = addDays(new Date(), 30);

/** voorstelling zoals de API hem geeft */
const voorstellingData = {
  id: 1,
  title: "De Notenkraker",
  description: "Kerstvoorstelling",
  prijzen: [{ id: "1", description: "volwassenen", prijs: 10 }],
  uitvoeringen: [{ id: 11, aanvang: binnenkort, aantal_plaatsen: 40, vrije_plaatsen: 10 }],
};

describe("navigatie", () => {
  const titels = (w: VueWrapper) => w.findAll("button").map((b) => b.text());

  it("een bezoeker ziet alleen de knop om in te loggen", async () => {
    const w = await mountPagina(NavBar);
    expect(titels(w)).toEqual(["leden login"]);
  });

  it("een speler ziet ook reserveringen en logs", async () => {
    inloggen("speler", "Speler");
    const w = await mountPagina(NavBar);
    expect(titels(w)).toEqual(["Bestellen", "Reserveringen", "Logs", "Uitloggen"]);
    expect(w.text()).toContain("Speler");
  });

  it("een beheerder ziet ook het beheer", async () => {
    inloggen("admin");
    const w = await mountPagina(NavBar);
    expect(titels(w)).toEqual([
      "Bestellen",
      "Reserveringen",
      "Logs",
      "Voorstellingen",
      "Gebruikers",
      "E-mail",
      "Queues",
      "Uitloggen",
    ]);
  });

  it("logt uit", async () => {
    inloggen("speler", "Speler");
    const w = await mountPagina(NavBar);
    await w.findAll("button").find((b) => b.text() === "Uitloggen")!.trigger("click");
    await flushPromises();
    expect(localStorage.getItem("user")).toBeNull();
  });

  // het logo is een link naar de voorstellingen: een schermlezer noemt de naam van de site, niet "logo"
  it("het logo uit het thema heeft de naam van de site als alt-tekst", async () => {
    useSiteTheme().value = { name: "Sempre Crescendo", logo: "logo.png", colors: {} };
    const w = await mountPagina(NavBar);
    const logo = w.find(".tt-navbar__logo img");
    expect(logo.attributes("alt")).toBe("Sempre Crescendo");
    expect(logo.attributes("src")).toBe("/theme/logo.png");
  });

  it("zonder logo in het thema geen (lege) link", async () => {
    const w = await mountPagina(NavBar);
    expect(w.find(".tt-navbar__logo").exists()).toBe(false);
  });

  it("toont op mobiel een menu voor ingelogde gebruikers", async () => {
    inloggen("speler", "Speler");
    const w = await mountPagina(NavBar, {}, mountOptions({ groot: false }));
    expect(w.text()).toContain("Uitloggen (Speler)");
    expect(w.findAll("button").length).toBeGreaterThan(4);
  });
});

describe("voorstellingen", () => {
  it("UitvoeringStatus: vrije plaatsen of uitverkocht met wachtlijst", async () => {
    const status = (uitvoering: InstanceType<typeof UitvoeringStatus>["$props"]["uitvoering"]) =>
      mount(UitvoeringStatus, { props: { uitvoering }, global: mountOptions() }).text().replace(/\s+/g, " ");
    expect(status({ vrije_plaatsen: 1, wachtlijst: 0, te_koop: 0, verkoopbaar: true })).toBe("1 vrije plaats");
    expect(status({ vrije_plaatsen: 0, wachtlijst: 3, te_koop: 2, verkoopbaar: false })).toBe(
      "Uitverkocht wachtlijst: 3, te koop: 2 (gesloten)",
    );
  });

  it("VoorstellingSummary: telt de plaatsen van alle uitvoeringen op", async () => {
    const voorstelling = new Voorstelling({
      ...voorstellingData,
      uitvoeringen: [
        { id: 11, aanvang: binnenkort, vrije_plaatsen: 10 },
        { id: 12, aanvang: addDays(binnenkort, 1), vrije_plaatsen: 5 },
      ],
    });
    const w = await mountPagina(VoorstellingSummary, { voorstelling });
    expect(w.text()).toContain("15 vrije plaatsen"); // 10 + 5
    expect(w.text()).toContain("De Notenkraker");
  });

  // op de startpagina staan meerdere knoppen "Kaarten bestellen": een schermlezer noemt ook de voorstelling
  it("VoorstellingSummary: de knop noemt de voorstelling", async () => {
    const w = await mountPagina(VoorstellingSummary, { voorstelling: new Voorstelling(voorstellingData) });
    expect(w.find("button").attributes("aria-label")).toBe("Kaarten bestellen voor De Notenkraker");
  });

  it("VoorstellingList: opent een voorstelling als je erop klikt", async () => {
    const w = await mountPagina(VoorstellingList, { voorstellingen: [new Voorstelling(voorstellingData)] });
    await w.find(".voorstelling").trigger("click");
    expect(nuxt.router.push).toHaveBeenCalledWith({ name: "voorstelling-id", params: { id: 1 } });
  });

  it("beheer: UitvoeringenList telt alle uitvoeringen op en navigeert per uitvoering", async () => {
    const uitvoeringen = [
      new Uitvoering({ id: 11, aanvang: binnenkort, gereserveerd: 12, vrije_plaatsen: 28 }),
      new Uitvoering({ id: 12, aanvang: addDays(binnenkort, 1), gereserveerd: 30, vrije_plaatsen: 10 }),
    ];
    const w = await mountPagina(UitvoeringenList, { uitvoeringen, uitvoeringId: 12 });
    expect(w.text()).toContain("42 gereserveerd"); // 12 + 30
    // eerst "alle voorstellingen", dan de uitvoeringen
    const blokken = w.findAll(".uitvoering-block");
    await blokken[2]!.trigger("click");
    expect(nuxt.router.push).toHaveBeenCalledWith({ name: "beheer-reserveringen", query: { uitvoering_id: 12 } });
    expect(blokken[2]!.classes()).toContain("uitvoering-block--active");
  });

  it("beheer: UitvoeringenList toont de aantallen als losse onderdelen", async () => {
    const uitvoeringen = [
      new Uitvoering({ id: 11, aanvang: binnenkort, gereserveerd: 40, vrije_plaatsen: 0, wachtlijst: 2, te_koop: 1 }),
    ];
    const w = await mountPagina(UitvoeringenList, { uitvoeringen, uitvoeringId: 11 });
    const onderdelen = w.findAll(".uitvoering-block")[1]!.findAll(".uitvoering-block__count");
    expect(onderdelen.map((onderdeel) => onderdeel.text())).toEqual([
      "40 gereserveerd",
      "Uitverkocht",
      "2 op wachtlijst",
      "1 te koop",
    ]);
  });

describe("uitklapbare tekst", () => {
  /**
   * jsdom rekent geen hoogtes uit: zet de hoogte van de hele tekst (scrollHeight)
   * en wat er ingeklapt zichtbaar is (clientHeight) vast
   */
  function tekstHoogte(scrollHeight: number, clientHeight: number) {
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(scrollHeight);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(clientHeight);
  }

  const mountTekst = () =>
    mountPagina(ExpandableText, { html: SanitizedHTML.from("<p>Een lange tekst</p>"), collapsedHeight: "4.5em" });
  const knopTekst = (w: VueWrapper) => w.find(".expandable__toggle").text();

  afterEach(() => vi.restoreAllMocks());

  it("toont geen 'Lees meer' als de tekst past", async () => {
    tekstHoogte(80, 80);
    const w = await mountTekst();
    expect(w.find(".expandable__toggle").exists()).toBe(false);
    expect(w.text()).toContain("Een lange tekst");
  });

  it("begint ingeklapt als de tekst niet past", async () => {
    tekstHoogte(500, 72);
    const w = await mountTekst();
    expect(knopTekst(w)).toBe("Lees meer");
    expect(w.find(".expandable__content").classes()).toContain("expandable__content--collapsed");
  });

  it("klapt uit tot de hoogte van de tekst en weer in", async () => {
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      callback(0);
      return 0;
    });
    tekstHoogte(500, 72);
    const w = await mountTekst();
    const inhoud = w.find(".expandable__content");

    await w.find(".expandable__toggle").trigger("click");
    expect(knopTekst(w)).toBe("Minder tonen");
    expect((inhoud.element as HTMLElement).style.maxHeight).toBe("500px");

    await w.find(".expandable__toggle").trigger("click");
    expect(knopTekst(w)).toBe("Lees meer");
    expect((inhoud.element as HTMLElement).style.maxHeight).toBe("4.5em");
  });
});

describe("uitvoeringen kiezen: één of meer", () => {
  const tweedeUitvoering = { id: 12, aanvang: addDays(binnenkort, 1), aantal_plaatsen: 40, vrije_plaatsen: 40 };

  it("toont bij één uitvoering geen keuzerondje, wel de datum en de status", async () => {
    nuxt.api.get.mockResolvedValue(voorstellingData);
    const w = await mountPagina(Uitvoeringen, { voorstelling: new Voorstelling(voorstellingData), uitvoeringId: 11 });
    expect(w.findAll(".uitvoering-tile")).toHaveLength(1);
    expect(w.findAll(".v-radio")).toHaveLength(0);
    expect(w.text()).toContain("10 vrije plaatsen");
  });

  it("toont bij meer uitvoeringen een keuzerondje per uitvoering", async () => {
    const data = { ...voorstellingData, uitvoeringen: [...voorstellingData.uitvoeringen, tweedeUitvoering] };
    nuxt.api.get.mockResolvedValue(data);
    const w = await mountPagina(Uitvoeringen, { voorstelling: new Voorstelling(data), uitvoeringId: null });
    expect(w.findAll(".v-radio")).toHaveLength(2);
  });

  // een schermlezer hoort bij elk keuzerondje de datum en de tijd, en daarna de status
  it("een keuzerondje heeft de datum en tijd als naam en de status als beschrijving", async () => {
    const data = { ...voorstellingData, uitvoeringen: [...voorstellingData.uitvoeringen, tweedeUitvoering] };
    nuxt.api.get.mockResolvedValue(data);
    const w = await mountPagina(Uitvoeringen, { voorstelling: new Voorstelling(data), uitvoeringId: null });
    const radio = w.find(".v-radio");
    expect(radio.attributes("aria-label")).toBe(`${formatDate(binnenkort, "EEEE d MMMM yyyy, HH:mm")} uur`);
    const status = w.find(`#${radio.attributes("aria-describedby")}`);
    expect(status.text()).toContain("10 vrije plaatsen");
  });
});

describe("uitvoeringen kiezen: vrije plaatsen bijwerken", () => {
  /** de API geeft de voorstelling met één uitvoering en `vrij` vrije plaatsen */
  const metVrijePlaatsen = (vrij: number) =>
    nuxt.api.get.mockResolvedValue({
      ...voorstellingData,
      uitvoeringen: [{ id: 11, aanvang: binnenkort, aantal_plaatsen: 40, vrije_plaatsen: vrij }],
    });

  async function mountUitvoeringen() {
    metVrijePlaatsen(10);
    return mountPagina(Uitvoeringen, { voorstelling: new Voorstelling(voorstellingData), uitvoeringId: null });
  }

  it("werkt bij als de server een wijziging aan de uitvoering meldt", async () => {
    const w = await mountUitvoeringen();
    metVrijePlaatsen(3);
    nuxt.serverEvents.send({ type: "uitvoering", id: 11 });
    await flushPromises();
    expect(w.text()).toContain("3 vrije plaatsen");
  });

  it("negeert wijzigingen aan uitvoeringen van een andere voorstelling", async () => {
    const w = await mountUitvoeringen();
    metVrijePlaatsen(3);
    nuxt.serverEvents.send({ type: "uitvoering", id: 99 });
    await flushPromises();
    expect(w.text()).toContain("10 vrije plaatsen");
  });

  it("haalt na een onderbreking van de verbinding opnieuw op", async () => {
    const w = await mountUitvoeringen();
    metVrijePlaatsen(3);
    nuxt.serverEvents.reconnect();
    await flushPromises();
    expect(w.text()).toContain("3 vrije plaatsen");
  });
});

  it("een uitvoering in het verleden is niet meer te koop", () => {
    expect(new Uitvoering({ aanvang: subDays(new Date(), 1) }).verkoopbaar).toBe(false);
  });
});

describe("meldingen", () => {
  it("toont een melding uit de meldingenbus, in de kleur van het type", async () => {
    const w = await mountPagina(NotifcationRenderer);
    useNotifyBus.emit({ message: "Ticket verwijderd", type: "error" });
    await flushPromises();
    expect(w.find(".v-snackbar").text()).toBe("Ticket verwijderd");
    expect(w.find(".v-snackbar").attributes("data-color")).toBe("red-darken-1");
  });

  it("verdwijnt vanzelf na de wachttijd", async () => {
    vi.useFakeTimers();
    const w = await mountPagina(NotifcationRenderer);
    useNotifyBus.emit({ message: "Opgeslagen", timeout: 1000 });
    await flushPromises();
    await vi.advanceTimersByTimeAsync(1100); // 1000 ms + marge
    expect(w.find(".v-snackbar").exists()).toBe(false);
  });

  it("de standaardlayout toont de navigatie, de pagina en de meldingen", async () => {
    wrapper = mount(DefaultLayout, { slots: { default: "<p>pagina</p>" }, global: mountOptions() });
    expect(wrapper.text()).toContain("leden login");
    expect(wrapper.text()).toContain("pagina");
  });
});

describe("centrale foutafhandeling (app.vue)", () => {
  /** nep-Nuxt-app: bewaart de hooks, zodat de test page:finish kan laten afgaan */
  function fakeNuxtApp() {
    const hooks = new Map<string, (() => void)[]>();
    const app = {
      hook(name: string, callback: () => void) {
        hooks.set(name, [...(hooks.get(name) ?? []), callback]);
      },
      callHook(name: string) {
        hooks.get(name)?.forEach((callback) => callback());
      },
    };
    vi.stubGlobal("useNuxtApp", () => app);
    return app;
  }

  /** de verstuurde meldingen */
  function meldingen() {
    const ontvangen: unknown[] = [];
    useNotifyBus.on((melding: unknown) => ontvangen.push(melding));
    return ontvangen;
  }

  /** app.vue met een pagina die `fout` gooit (bij het opstarten of in onMounted) */
  function mountApp(pagina: ReturnType<typeof defineComponent>) {
    return mount(App, {
      global: {
        ...mountOptions(),
        stubs: { NuxtLayout: { template: "<div><slot /></div>" }, NuxtPage: pagina },
      },
    });
  }

  // zoals de bestelpagina: de gegevens ophalen in onMounted, na het laden van de pagina
  const paginaDieFaaltNaLaden = defineComponent({
    setup() {
      vueOnMounted(async () => {
        await Promise.resolve();
        throw new ApiUnreachableError();
      });
      return () => null;
    },
  });

  const paginaDieFaaltBijOpstarten = defineComponent({
    setup() {
      throw new ApiUnreachableError();
    },
  });

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("maakt van een fout van een pagina een melding", async () => {
    const nuxtApp = fakeNuxtApp();
    const ontvangen = meldingen();
    wrapper = mountApp(paginaDieFaaltNaLaden);
    nuxtApp.callHook("page:finish");
    await flushPromises();
    expect(ontvangen).toEqual([
      { message: new ApiUnreachableError().message, type: "error", timeout: 15000 },
    ]);
  });

  // de melding staat in de layout, die er pas is als de pagina klaar is
  it("meldt een fout tijdens het laden pas als de pagina klaar is", async () => {
    const nuxtApp = fakeNuxtApp();
    const ontvangen = meldingen();
    wrapper = mountApp(paginaDieFaaltBijOpstarten);
    await flushPromises();
    expect(ontvangen).toEqual([]);

    nuxtApp.callHook("page:finish");
    expect(ontvangen).toHaveLength(1);
  });
});

describe("poster", () => {
  /** de poster laden met de gegeven afmetingen van het plaatje */
  async function posterVan(width: number, height: number) {
    const w = await mountPagina(VoorstellingPoster, { src: "poster.jpg", alt: "poster" });
    const image = w.find("img").element;
    Object.defineProperty(image, "naturalWidth", { value: width });
    Object.defineProperty(image, "naturalHeight", { value: height });
    await w.find("img").trigger("load");
    return w.find("img").classes();
  }

  // breder dan hoog (meer dan 10%) is liggend; vierkant en hoger dan breed is staand
  it.each([
    { afmetingen: "1600×900", width: 1600, height: 900, indeling: "voorstelling-poster--landscape" },
    { afmetingen: "600×900", width: 600, height: 900, indeling: "voorstelling-poster--portrait" },
    { afmetingen: "800×800", width: 800, height: 800, indeling: "voorstelling-poster--portrait" },
  ])("een plaatje van $afmetingen krijgt $indeling", async ({ width, height, indeling }) => {
    expect(await posterVan(width, height)).toContain(indeling);
  });
});

describe("doorstuurpagina's", () => {
  it("de startpagina stuurt een bezoeker naar de voorstellingen", async () => {
    await mountPagina(Start);
    expect(nuxt.router.replace).toHaveBeenCalledWith({ name: "voorstelling" });
  });

  it("de startpagina stuurt een ingelogde gebruiker naar de reserveringen", async () => {
    inloggen("speler");
    await mountPagina(Start);
    expect(nuxt.router.replace).toHaveBeenCalledWith({ name: "beheer-reserveringen" });
  });

  it("reserveren gaat bij één voorstelling meteen naar die voorstelling", async () => {
    nuxt.api.get.mockResolvedValue([voorstellingData]);
    wrapper = mount({ components: { ReserverenStart }, template: "<Suspense><ReserverenStart /></Suspense>" }, { global: mountOptions() });
    await flushPromises();
    expect(nuxt.router.replace).toHaveBeenCalledWith({ name: "voorstelling-id", params: { id: 1 } });
  });

  it("niet gevonden verwijst naar de voorstellingen", async () => {
    const w = await mountPagina(NietGevonden);
    expect(w.text()).toContain("Bestelling niet gevonden");
    expect(w.text()).toContain("Naar de voorstellingen");
  });
});

describe("pagina's met een reservering", () => {
  const reservering = {
    id: "r1",
    naam: "Anna",
    email: "anna@mail.example",
    uitvoering: { id: 11, aanvang: binnenkort, voorstelling: { id: 1, title: "De Notenkraker" } },
    tickets: [{ id: 1, prijs: { id: "1", description: "volwassenen", prijs: 10 }, aantal: 2 }],
    payments: [],
    logs: [],
  };

  it("een voorstelling openen toont het reserveringsformulier", async () => {
    nuxt.api.get.mockResolvedValue(voorstellingData);
    const w = await mountPagina(VoorstellingPagina);
    expect(nuxt.api.get).toHaveBeenCalledWith("/voorstelling/r1", {
      params: { include: ["uitvoeringen", "prijzen"] },
    });
    expect(w.text()).toContain("volwassenen");
  });

  it("een reservering wijzigen laadt de reservering en de voorstelling", async () => {
    nuxt.api.get.mockResolvedValueOnce(reservering).mockResolvedValueOnce(voorstellingData);
    const w = await mountPagina(ReserveringWijzigen);
    expect(nuxt.api.get).toHaveBeenLastCalledWith("/voorstelling/1");
    expect(w.text()).toContain("Alle kaarten annuleren");
  });

  it("een onbekende reservering gaat naar 'niet gevonden'", async () => {
    nuxt.api.get.mockRejectedValue(new Error("404"));
    await mountPagina(ReserveringWijzigen);
    expect(nuxt.router.replace).toHaveBeenCalledWith({ name: "not-found", params: { id: "r1" } });
  });

  it("geslaagd bedankt en noemt het e-mailadres", async () => {
    nuxt.api.get.mockResolvedValue(reservering);
    const w = await mountPagina(Geslaagd);
    expect(w.text()).toContain("Bestelling geslaagd");
    expect(w.text()).toContain("Je kaarten komen per mail naar anna@mail.example");
  });

  it("geslaagd op de wachtlijst legt uit dat betalen later komt", async () => {
    nuxt.api.get.mockResolvedValue({ ...reservering, wachtlijst: true });
    const w = await mountPagina(Geslaagd);
    expect(w.text()).toContain("Je staat op de wachtlijst");
    expect(w.text()).toContain("Pas dan hoef je te betalen");
  });

  it("mislukt biedt opnieuw betalen aan", async () => {
    nuxt.api.get.mockResolvedValue(reservering);
    const w = await mountPagina(Mislukt);
    expect(w.text()).toContain("De betaling is mislukt");
    expect(w.findAll("button").map((button) => button.text())).toContain("Opnieuw betalen");
  });
});

describe("beheerpagina's", () => {
  beforeEach(() => inloggen("admin"));

  it("reserveringen: laadt de reserveringen en scheidt de wachtlijst", async () => {
    nuxt.api.get.mockImplementation(async (url: string) =>
      url === "/reservering"
        ? [
            { id: "a", naam: "Anna", email: "a@mail.example", wachtlijst: false, tickets: [], aantal: 2 },
            { id: "b", naam: "Bert", email: "b@mail.example", wachtlijst: true, tickets: [], aantal: 1 },
          ]
        : [],
    );
    const w = await mountPagina(BeheerReserveringen);
    expect(nuxt.api.get).toHaveBeenCalledWith("/reservering", {
      params: { include: ["tickets", "payments"], order: "-created_at" },
    });
    expect(w.text()).toContain("Gereserveerd");
    expect(w.text()).toContain("Wachtlijst");
  });

  it("reserveringen van één uitvoering: vraagt alleen die op, op naam gesorteerd", async () => {
    nuxt = nuxtGlobals({ route: { params: {}, query: { uitvoering_id: "12" } } });
    nuxt.api.get.mockResolvedValue([]);
    await mountPagina(BeheerReserveringen);
    const reserveringAanvragen = nuxt.api.get.mock.calls.filter(([url]) => url === "/reservering");
    expect(reserveringAanvragen).toEqual([
      ["/reservering", { params: { include: ["tickets", "payments"], order: "naam", uitvoering_id: 12 } }],
    ]);
  });

  /** aantal keer dat de lijst met reserveringen is opgehaald */
  const reserveringenOpgehaald = () => nuxt.api.get.mock.calls.filter(([url]) => url === "/reservering").length;

  it("reserveringen: haalt één keer opnieuw op na een reeks wijzigingen van de server", async () => {
    vi.useFakeTimers();
    nuxt.api.get.mockResolvedValue([]);
    await mountPagina(BeheerReserveringen);
    const voor = reserveringenOpgehaald();
    // één actie geeft vaak meerdere meldingen kort na elkaar (verzoek + jobs)
    nuxt.serverEvents.send({ type: "uitvoering", id: 11 });
    nuxt.serverEvents.send({ type: "uitvoering", id: 11 });
    await vi.advanceTimersByTimeAsync(300); // wacht tot het stil is
    expect(reserveringenOpgehaald()).toBe(voor + 1);
  });

  it("reserveringen: haalt na een onderbreking van de verbinding opnieuw op", async () => {
    vi.useFakeTimers();
    nuxt.api.get.mockResolvedValue([]);
    await mountPagina(BeheerReserveringen);
    const voor = reserveringenOpgehaald();
    nuxt.serverEvents.reconnect();
    await vi.advanceTimersByTimeAsync(300);
    expect(reserveringenOpgehaald()).toBe(voor + 1);
  });

  it("reserveringen: pollt niet meer", async () => {
    vi.useFakeTimers();
    nuxt.api.get.mockResolvedValue([]);
    await mountPagina(BeheerReserveringen);
    const voor = reserveringenOpgehaald();
    await vi.advanceTimersByTimeAsync(5 * 60_000); // vijf minuten zonder meldingen
    expect(reserveringenOpgehaald()).toBe(voor);
  });


  it("voorstellingen: verwijdert een voorstelling na bevestiging", async () => {
    vi.stubGlobal("confirm", () => true);
    nuxt.api.get.mockResolvedValue([voorstellingData]);
    nuxt.api.del.mockResolvedValue({});
    const w = await mountPagina(BeheerVoorstellingen);
    await w.find("[aria-label='Verwijderen']").trigger("click");
    await flushPromises();
    expect(nuxt.api.del).toHaveBeenCalledWith("/voorstelling/1");
    expect(w.findAll(".voorstelling-row")).toHaveLength(0);
  });

  it("voorstellingen: meldt het als verwijderen niet mag en houdt de voorstelling", async () => {
    vi.stubGlobal("confirm", () => true);
    const meldingen: string[] = [];
    const luister = (melding: unknown) => meldingen.push((melding as { message: string }).message);
    useNotifyBus.on(luister);
    nuxt.api.get.mockResolvedValue([voorstellingData]);
    nuxt.api.del.mockRejectedValue(Object.assign(new Error("400"), { data: "Er zijn nog reserveringen" }));
    const w = await mountPagina(BeheerVoorstellingen);
    await w.find("[aria-label='Verwijderen']").trigger("click");
    await flushPromises();
    useNotifyBus.off(luister);
    expect(meldingen).toEqual(["Verwijderen lukte niet: Er zijn nog reserveringen"]);
    expect(w.findAll(".voorstelling-row")).toHaveLength(1);
  });

  it("voorstellingen: toont per voorstelling de speeldata, uitvoeringen en bezetting", async () => {
    const aanvang = new Date(2030, 1, 1, 20, 0);
    nuxt.api.get.mockResolvedValue([
      {
        ...voorstellingData,
        uitvoeringen: [
          { id: 11, aanvang, aantal_plaatsen: 40, gereserveerd: 12 },
          { id: 12, aanvang: addDays(aanvang, 1), aantal_plaatsen: 40, gereserveerd: 30 },
        ],
      },
    ]);
    const w = await mountPagina(BeheerVoorstellingen);
    const gegevens = w.findAll(".voorstelling-row__meta span").map((deel) => deel.text());
    // 12 + 30 van 40 + 40
    expect(gegevens).toEqual(["1 en 2 februari 2030", "2 uitvoeringen", "42 van 80 plaatsen gereserveerd"]);
  });

  it("voorstellingen: markeert een niet-actieve voorstelling", async () => {
    nuxt.api.get.mockResolvedValue([{ ...voorstellingData, active: false }, { ...voorstellingData, id: 2, active: true }]);
    const w = await mountPagina(BeheerVoorstellingen);
    const rijen = w.findAll(".voorstelling-row");
    expect(rijen[0]!.text()).toContain("Niet actief");
    expect(rijen[1]!.text()).not.toContain("Niet actief");
  });

  it("voorstellingen: opent de voorstelling als je op de rij klikt", async () => {
    nuxt.api.get.mockResolvedValue([voorstellingData]);
    const w = await mountPagina(BeheerVoorstellingen);
    await w.find(".voorstelling-row").trigger("click");
    expect(nuxt.router.push).toHaveBeenCalledWith({ name: "beheer-voorstelling-id", params: { id: 1 } });
  });

  it("voorstellingen: toont met de schakelaar ook niet-actieve voorstellingen", async () => {
    nuxt.api.get.mockResolvedValue([]);
    const w = await mountPagina(BeheerVoorstellingen);
    await w.find(".v-checkbox input").setValue(true);
    await flushPromises();
    expect(nuxt.api.get).toHaveBeenLastCalledWith("/voorstelling", {
      params: { include: ["prijzen", "uitvoeringen"], all: true },
    });
  });

  it("voorstelling wijzigen laadt de voorstelling in het formulier", async () => {
    nuxt.api.get.mockResolvedValue(voorstellingData);
    const w = await mountPagina(BeheerVoorstellingWijzigen);
    expect(w.text()).toContain("Voorstelling");
    expect(w.findAll("input").map((i) => (i.element as HTMLInputElement).value)).toContain("De Notenkraker");
  });

  it("een nieuwe voorstelling staat standaard op actief", async () => {
    const w = await mountPagina(BeheerVoorstellingNieuw);
    const actief = w.findAll(".v-checkbox").find((veld) => veld.text().includes("Actief"))!;
    expect((actief.find("input").element as HTMLInputElement).checked).toBe(true);
  });

  it("voorstelling toevoegen begint met een leeg formulier", async () => {
    const w = await mountPagina(BeheerVoorstellingNieuw);
    expect(w.findAll("input").map((i) => (i.element as HTMLInputElement).value)).not.toContain("De Notenkraker");
  });

  it("queues: haalt een sessie op en toont bull-board in een iframe", async () => {
    nuxt.api.post.mockResolvedValue({ url: "/api/queues" });
    const w = await mountPagina(Queues);
    expect(nuxt.api.post).toHaveBeenCalledWith("/auth/queues", {});
    expect(w.find("iframe").attributes("src")).toBe("/api/queues");
  });

  it("queues: toont een melding als de sessie niet lukt", async () => {
    nuxt.api.post.mockRejectedValue(new Error("Access denied"));
    const w = await mountPagina(Queues);
    expect(w.text()).toContain("Access denied");
  });
});

describe("Vuetify-plugin", () => {
  /** theme.json van een echt thema (themes/<naam>) */
  const themeJson = (name: string) => JSON.parse(readFileSync(resolve(import.meta.dirname, `../../../themes/${name}/theme.json`), "utf8"));

  /**
   * Draait de plugin met het antwoord van /theme/theme.json (of een fout) en geeft
   * terug wat Vuetify meekrijgt en wat er in de <head> komt.
   */
  async function runPlugin(themeResponse: () => Promise<unknown>) {
    vi.stubGlobal("$fetch", vi.fn(themeResponse));
    const useHead = vi.fn();
    vi.stubGlobal("useHead", useHead);
    const { default: vuetifyPlugin } = await import("~/plugins/vuetify");
    let beforeCreate: ((args: { vuetifyOptions: Record<string, unknown> }) => void) | undefined;
    await (vuetifyPlugin as unknown as (app: unknown) => Promise<void>)({
      hook: (_name: string, callback: typeof beforeCreate) => (beforeCreate = callback),
    });
    const vuetifyOptions: Record<string, unknown> = {};
    beforeCreate!({ vuetifyOptions });
    const [head] = useHead.mock.calls[0]!;
    const links: string[] = head.link.map((link: { href: string }) => link.href);
    return { vuetifyOptions, title: head.title, links, fetchedUrl: ($fetch as unknown as Mock).mock.calls[0]![0] };
  }

  it("haalt het thema op van de server en zet het md3-blueprint en de kleuren", async () => {
    const { vuetifyOptions, fetchedUrl } = await runPlugin(async () => themeJson("semprecrescendo"));
    expect(fetchedUrl).toBe("/theme/theme.json");
    expect(vuetifyOptions.blueprint).toBeDefined();
    expect(vuetifyOptions.theme).toMatchObject({
      defaultTheme: "light",
      themes: { light: { colors: { primary: "#2c4069" }, variables: { "high-emphasis-opacity": 1 } } },
    });
  });

  it("zet de naam van de organisatie in de titel en in het thema voor de navigatie", async () => {
    const { title } = await runPlugin(async () => themeJson("semprecrescendo"));
    expect(title).toBe("Sempre Crescendo - Reserveren");
    expect(useSiteTheme().value.name).toBe("Sempre Crescendo");
  });

  it("laadt favicon en eigen opmaak uit het thema", async () => {
    const { links } = await runPlugin(async () => themeJson("semprecrescendo"));
    expect(links).toEqual(["/theme/favicon.ico", "/theme/site.css"]);
  });

  // fontUrl: een stylesheet met een lettertype, op de eigen site (de CSP staat niets van buiten toe)
  it("laadt het eigen lettertype van een organisatie die er een heeft", async () => {
    const { links } = await runPlugin(async () => ({ ...themeJson("semprecrescendo"), fontUrl: "/theme/fonts.css" }));
    expect(links).toContain("/theme/fonts.css");
  });

  it("zonder thema op de server: neutrale opmaak in plaats van een kapotte site", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { vuetifyOptions, title } = await runPlugin(() => Promise.reject(new Error("404")));
    expect(title).toBe("Theater tickets - Reserveren");
    expect(vuetifyOptions.theme).toMatchObject({ defaultTheme: "light", themes: { light: { colors: {} } } });
  });
});

