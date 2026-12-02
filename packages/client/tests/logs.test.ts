// @vitest-environment jsdom
/**
 * Beheer: het logoverzicht (BeheerLogList) en het Log-model.
 *
 * Echt: het component en de modellen. Nep: Vuetify (stubs), useAPI (vaste
 * antwoorden), de router, en v3-infinite-loading: die vraagt in de browser
 * "laad meer" zodra je naar beneden scrolt; de nep vraagt het één keer bij het
 * tonen en houdt bij of er meer is (loaded) of niet (complete).
 */
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { defineComponent } from "vue";
import { nuxtGlobals } from "./helpers/vue";
import { mountOptions } from "./helpers/mount";
import LogList from "~/components/beheer/LogList.vue";
import { Log } from "~/models";

const scroll = vi.hoisted(() => ({ toestand: "" }));

vi.mock("v3-infinite-loading", () => ({
  default: defineComponent({
    emits: ["infinite"],
    mounted() {
      this.$emit("infinite", {
        loaded: () => (scroll.toestand = "loaded"),
        complete: () => (scroll.toestand = "complete"),
        error: () => (scroll.toestand = "error"),
      });
    },
    template: "<div class='infinite' />",
  }),
}));

let nuxt: ReturnType<typeof nuxtGlobals>;
let wrapper: VueWrapper | undefined;

beforeEach(() => {
  scroll.toestand = "";
  nuxt = nuxtGlobals();
});

afterEach(() => wrapper?.unmount());

/** een logregel zoals de API hem geeft */
const log = (id: number, naam: string, email = `${naam.toLowerCase()}@mail.example`) => ({
  id,
  message: "Mail 'Kaarten' verzonden",
  created_at: "2030-02-01T19:00:00Z",
  reservering: { id: `r${id}`, naam, email },
});

async function mountLogs(logs: unknown[]) {
  nuxt.api.get.mockResolvedValue(logs);
  wrapper = mount(LogList, { global: mountOptions() });
  await flushPromises();
  return wrapper;
}

const namen = (w: VueWrapper) => w.findAll(".loglist > div:not(.infinite)").map((r) => r.findAll("div")[1]!.text());

describe("Log", () => {
  it("zet de datum om en maakt van de reservering een model", () => {
    const l = new Log(log(1, "Anna") as never);
    expect(l.created_at).toEqual(new Date("2030-02-01T19:00:00Z"));
    expect(l.reservering?.naam).toBe("Anna");
  });
});

describe("logoverzicht", () => {
  it("haalt de eerste 20 regels op en weet dat er niet meer zijn", async () => {
    const w = await mountLogs([log(1, "Anna"), log(2, "Bert")]);
    expect(nuxt.api.get).toHaveBeenCalledWith("/log", { params: { limit: 20, page: 0, include: ["reservering"] } });
    expect(namen(w)).toEqual(["Anna anna@mail.example", "Bert bert@mail.example"]);
    expect(scroll.toestand).toBe("complete"); // minder dan 20: einde bereikt
  });

  it("vraagt meer op zolang er volle pagina's komen", async () => {
    await mountLogs(Array.from({ length: 20 }, (_, i) => log(i + 1, `Bezoeker${i}`)));
    expect(scroll.toestand).toBe("loaded");
  });

  it("filtert op naam of e-mail en zet de treffer vet", async () => {
    const w = await mountLogs([log(1, "Anna"), log(2, "Bert")]);
    await w.find("input").setValue("ann");
    expect(namen(w)).toEqual(["Anna anna@mail.example"]);
    expect(w.find(".loglist b").text()).toBe("Ann");
  });

  it("opent de details als je op een regel klikt", async () => {
    const w = await mountLogs([log(1, "Anna")]);
    await w.find(".loglist > div").trigger("click");
    expect(nuxt.router.push).toHaveBeenCalledWith({ name: "reserveren-id-details", params: { id: "r1" } });
  });

  it("toont een geannuleerde reservering zonder link", async () => {
    const w = await mountLogs([{ ...log(1, "Anna"), reservering: undefined }]);
    expect(w.text()).toContain("(geannuleerd)");
    expect(w.find("a[title='Open in nieuw window']").exists()).toBe(false);
  });

  it("voert html in een naam niet uit (de naam vult een bezoeker zelf in)", async () => {
    const w = await mountLogs([log(1, "<img src=x onerror=alert(1)>", "x@mail.example")]);
    expect(w.find(".loglist img").exists()).toBe(false);
    expect(namen(w)[0]).toBe("<img src=x onerror=alert(1)> x@mail.example");
  });

  it("zoeken met tekens als ( of [ werkt gewoon", async () => {
    const w = await mountLogs([log(1, "Anna (gast)", "anna@mail.example")]);
    await w.find("input").setValue("(gast");
    expect(namen(w)).toEqual(["Anna (gast) anna@mail.example"]);
  });
});
