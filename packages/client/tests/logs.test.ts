// @vitest-environment jsdom
/**
 * Beheer: het logoverzicht (BeheerLogList) en het Log-model.
 *
 * Echt: het component en de modellen. Nep: Vuetify (stubs), useAPI (vaste
 * antwoorden), de router, en v-infinite-scroll (zie tests/helpers/ui.ts): die
 * laadt bij het tonen de eerste pagina; de tests klikken op "Meer laden" voor
 * de volgende, waar de browser dat bij scrollen vanzelf doet.
 */
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { nuxtGlobals } from "./helpers/vue";
import { mountOptions } from "./helpers/mount";
import LogList from "~/components/beheer/LogList.vue";
import { Log } from "~/models";

let nuxt: ReturnType<typeof nuxtGlobals>;
let wrapper: VueWrapper | undefined;

beforeEach(() => {
  nuxt = nuxtGlobals();
});

afterEach(() => {
  wrapper?.unmount();
  vi.useRealTimers();
});

/** een logregel zoals de API hem geeft */
const log = (id: number, naam: string, email = `${naam.toLowerCase()}@mail.example`, created_at = "2030-02-01T19:00:00Z") => ({
  id,
  message: "Mail 'Kaarten' verzonden",
  created_at,
  reservering: { id: `r${id}`, naam, email },
});

/** een volle pagina (20 regels): er kan dus meer zijn */
const vollePagina = (vanaf = 1) => Array.from({ length: 20 }, (_, index) => log(vanaf + index, `Bezoeker${vanaf + index}`));

async function mountLogs(...paginas: unknown[][]) {
  for (const pagina of paginas) nuxt.api.get.mockResolvedValueOnce(pagina);
  wrapper = mount(LogList, { global: mountOptions() });
  await flushPromises();
  return wrapper;
}

const namen = (w: VueWrapper) =>
  w.findAll(".loglist__row").map((rij) => `${rij.find(".loglist__name").text()} ${rij.find(".loglist__email").text()}`);
const meerLaden = (w: VueWrapper) => w.findAll("button").find((knop) => knop.text() === "Meer laden");

/** zoektekst invullen en wachten tot de vertraging (300 ms) voorbij is */
async function zoeken(w: VueWrapper, tekst: string) {
  vi.useFakeTimers();
  await w.find(".loglist__search input").setValue(tekst);
  await vi.advanceTimersByTimeAsync(300);
  vi.useRealTimers();
  await flushPromises();
}

describe("Log", () => {
  // oudere regels bevatten de status van Mollie in het Engels; de API schrijft nu bv. "Betaald: ..."
  it.each([
    { bericht: "Status 5x toegang: €50.00: paid", tekst: "Betaald: 5x toegang: €50.00" },
    { bericht: "Status 2x toegang: €20.00: expired", tekst: "Betaling verlopen: 2x toegang: €20.00" },
    { bericht: "Status 1x volwassene: €10.00\n1x kind: €5.00: canceled", tekst: "Betaling geannuleerd: 1x volwassene: €10.00, 1x kind: €5.00" },
    { bericht: "Mail 'Kaarten' verzonden", tekst: "Mail 'Kaarten' verzonden" },
  ])("toont '$bericht' als '$tekst'", ({ bericht, tekst }) => {
    expect(new Log({ ...log(1, "Anna"), message: bericht } as never).text).toBe(tekst);
  });

  it("zet de datum om en maakt van de reservering een model", () => {
    const l = new Log(log(1, "Anna") as never);
    expect(l.created_at).toEqual(new Date("2030-02-01T19:00:00Z"));
    expect(l.reservering?.naam).toBe("Anna");
  });
});

describe("logoverzicht", () => {
  it("haalt bij het openen de eerste 20 regels op", async () => {
    const w = await mountLogs([log(1, "Anna"), log(2, "Bert")]);
    expect(nuxt.api.get).toHaveBeenCalledWith("/log", { params: { limit: 20, page: 0, include: ["reservering"] } });
    expect(namen(w)).toEqual(["Anna anna@mail.example", "Bert bert@mail.example"]);
  });

  it("meldt het einde als er minder dan 20 regels komen", async () => {
    const w = await mountLogs([log(1, "Anna")]);
    expect(w.text()).toContain("Geen oudere regels.");
    expect(meerLaden(w)).toBeUndefined();
  });

  it("laadt de volgende pagina erbij zolang er volle pagina's komen", async () => {
    const w = await mountLogs(vollePagina(1), [log(21, "Laatste")]);
    await meerLaden(w)!.trigger("click");
    await flushPromises();
    expect(nuxt.api.get).toHaveBeenLastCalledWith("/log", { params: { limit: 20, page: 1, include: ["reservering"] } });
    expect(w.findAll(".loglist__row")).toHaveLength(21); // 20 + 1
  });

  it("zet de regels onder een kop per dag", async () => {
    const w = await mountLogs([
      log(1, "Anna", undefined, "2030-02-02T10:00:00"),
      log(2, "Bert", undefined, "2030-02-01T20:00:00"),
      log(3, "Cor", undefined, "2030-02-01T19:00:00"),
    ]);
    const koppen = w.findAll(".loglist__day-title").map((kop) => kop.text());
    expect(koppen).toEqual(["zaterdag 2 februari 2030", "vrijdag 1 februari 2030"]);
  });

  it("zoekt via de API in alle regels en begint opnieuw bij de eerste pagina", async () => {
    const w = await mountLogs(vollePagina(1));
    nuxt.api.get.mockResolvedValueOnce([log(99, "Anna")]);
    await zoeken(w, "ann");
    expect(nuxt.api.get).toHaveBeenLastCalledWith("/log", {
      params: { limit: 20, page: 0, include: ["reservering"], zoek: "ann" },
    });
    expect(namen(w)).toEqual(["Anna anna@mail.example"]);
  });

  it("zet de zoektreffer vet", async () => {
    const w = await mountLogs([]);
    nuxt.api.get.mockResolvedValueOnce([log(1, "Anna")]);
    await zoeken(w, "ann");
    expect(w.find(".loglist__name b").text()).toBe("Ann");
  });

  it("zegt het als er niets gevonden is", async () => {
    const w = await mountLogs([log(1, "Anna")]);
    nuxt.api.get.mockResolvedValueOnce([]);
    await zoeken(w, "xyz");
    expect(w.text()).toContain("Niets gevonden.");
  });

  it("meldt een fout bij ophalen en kan het opnieuw proberen", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    nuxt.api.get.mockRejectedValueOnce(new Error("netwerk weg"));
    wrapper = mount(LogList, { global: mountOptions() });
    await flushPromises();
    expect(wrapper.text()).toContain("De logs konden niet worden opgehaald.");

    nuxt.api.get.mockResolvedValueOnce([log(1, "Anna")]);
    await wrapper.findAll("button").find((knop) => knop.text() === "Opnieuw")!.trigger("click");
    await flushPromises();
    expect(namen(wrapper)).toEqual(["Anna anna@mail.example"]);
  });

  it("opent de details als je op een regel klikt", async () => {
    const w = await mountLogs([log(1, "Anna")]);
    await w.find(".loglist__row").trigger("click");
    expect(nuxt.router.push).toHaveBeenCalledWith({ name: "reserveren-id-details", params: { id: "r1" } });
  });

  it("toont een regel van een verwijderde reservering zonder link", async () => {
    const w = await mountLogs([{ ...log(1, "Anna"), reservering: undefined }]);
    expect(w.text()).toContain("reservering verwijderd");
    expect(w.find("[aria-label='Openen in nieuw venster']").exists()).toBe(false);
  });

  it("voert html in een naam niet uit (de naam vult een bezoeker zelf in)", async () => {
    const w = await mountLogs([log(1, "<img src=x onerror=alert(1)>", "x@mail.example")]);
    expect(w.find(".loglist img").exists()).toBe(false);
    expect(namen(w)[0]).toBe("<img src=x onerror=alert(1)> x@mail.example");
  });

  it("zoeken met tekens als ( of [ werkt gewoon", async () => {
    const w = await mountLogs([]);
    nuxt.api.get.mockResolvedValueOnce([log(1, "Anna (gast)", "anna@mail.example")]);
    await zoeken(w, "(gast");
    expect(w.find(".loglist__name b").text()).toBe("(gast");
  });
});
