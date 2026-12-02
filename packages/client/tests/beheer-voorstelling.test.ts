// @vitest-environment jsdom
/**
 * Beheer: een voorstelling bewerken (BeheerVoorstellingEdit) met prijzen en
 * uitvoeringen (BeheerVoorstellingEditUitvoering, InputDate).
 *
 * Echt: de componenten en de modellen. Nep: Vuetify (stubs; een select is een
 * <select>), useAPI (vaste antwoorden), de router en window.confirm.
 */
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import type { Mock } from "vitest";
import { reactive } from "vue";
import { format } from "date-fns";
import { nuxtGlobals } from "./helpers/vue";
import { mountOptions } from "./helpers/mount";
import Edit from "~/components/beheer/voorstelling/Edit.vue";
import EditUitvoering from "~/components/beheer/voorstelling/EditUitvoering.vue";
import InputDate from "~/components/inputDate.vue";
import { Uitvoering, Voorstelling } from "~/models";

let nuxt: ReturnType<typeof nuxtGlobals>;
let wrapper: VueWrapper | undefined;

beforeEach(() => {
  nuxt = nuxtGlobals();
});

afterEach(() => wrapper?.unmount());

const premiere = new Date(2030, 1, 1, 20, 0);

/** een bestaande voorstelling met twee prijzen en één uitvoering */
function bestaande() {
  return new Voorstelling({
    id: 5,
    title: "De Notenkraker",
    description: "Kerstvoorstelling",
    prijzen: [
      { id: "1", description: "volwassenen", prijs: 10 },
      { id: "2", description: "kinderen", prijs: 5 },
    ],
    uitvoeringen: [{ id: 11, aanvang: premiere, deur_open: premiere, aantal_plaatsen: 40 }],
  });
}

function mountEdit(v = bestaande()) {
  const voorstelling = reactive(v) as Voorstelling;
  wrapper = mount(Edit, { props: { voorstelling }, global: mountOptions() });
  return { wrapper, voorstelling };
}

/** de prijsregels zoals in de tabel: [omschrijving, prijs] */
const prijzen = (v: Voorstelling) => v.prijzen.map((p) => [p.description, p.prijs]);

const plusKnoppen = (w: VueWrapper) => w.findAll("button").filter((b) => b.find("[icon='mdi-plus']").exists());

describe("prijzen", () => {
  it("voegt een nieuwe prijs toe, op volgorde van hoog naar laag", async () => {
    const { wrapper, voorstelling } = mountEdit();
    const nieuw = wrapper.findAll("tr").find((tr) => tr.find("select").exists() && !tr.find("[icon='mdi-delete']").exists())!;
    const [omschrijving, bedrag] = nieuw.findAll("input");
    await omschrijving!.setValue("studenten");
    await bedrag!.setValue("7.5");
    await plusKnoppen(wrapper)[0]!.trigger("click");

    expect(prijzen(voorstelling)).toEqual([
      ["volwassenen", 10],
      ["studenten", 7.5],
      ["kinderen", 5],
    ]);
  });

  it("vraagt bevestiging voor het verwijderen van een bestaande prijs", async () => {
    vi.stubGlobal("confirm", () => false);
    const { wrapper, voorstelling } = mountEdit();
    await wrapper.findAll("button").find((b) => b.find("[icon='mdi-delete']").exists())!.trigger("click");
    expect(voorstelling.prijzen).toHaveLength(2);
  });

  it("verwijdert een bestaande prijs na bevestiging", async () => {
    vi.stubGlobal("confirm", () => true);
    const { wrapper, voorstelling } = mountEdit();
    await wrapper.findAll("button").find((b) => b.find("[icon='mdi-delete']").exists())!.trigger("click");
    expect(prijzen(voorstelling)).toEqual([["kinderen", 5]]);
  });
});

describe("uitvoeringen", () => {
  it("stelt als nieuwe uitvoering de dag na de laatste voor", async () => {
    const { wrapper } = mountEdit();
    await flushPromises();
    const nieuw = wrapper.findAllComponents(EditUitvoering).at(-1)!;
    expect(nieuw.props("uitvoering").aanvang).toEqual(new Date(2030, 1, 2, 20, 0));
    expect(nieuw.props("uitvoering").aantal_plaatsen).toBe(40);
  });

  it("voegt de nieuwe uitvoering toe, op datum", async () => {
    const { wrapper, voorstelling } = mountEdit();
    await flushPromises();
    await wrapper.findAllComponents(EditUitvoering).at(-1)!.find("button").trigger("click");
    expect(voorstelling.uitvoeringen.map((u) => u.aanvang)).toEqual([premiere, new Date(2030, 1, 2, 20, 0)]);
  });
});

describe("opslaan", () => {
  it("slaat een bestaande voorstelling op en gaat terug naar het overzicht", async () => {
    nuxt.api.put.mockResolvedValue({});
    const { wrapper, voorstelling } = mountEdit();
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(nuxt.api.put).toHaveBeenCalledWith("/voorstelling/5", voorstelling.serialize());
    expect(nuxt.router.push).toHaveBeenCalledWith({ name: "beheer-voorstelling" });
  });

  it("gaat na het aanmaken naar de bewerkpagina van de nieuwe voorstelling", async () => {
    nuxt.api.post.mockResolvedValue({ id: 42 });
    const { wrapper } = mountEdit(new Voorstelling({ title: "Nieuw", description: "d" }));
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(nuxt.router.push).toHaveBeenCalledWith({ name: "beheer-voorstelling-id", params: { id: 42 } });
  });

  it("toont de melding van de API als opslaan niet mag", async () => {
    nuxt.api.put.mockRejectedValue(
      Object.assign(new Error('[PUT] "/api/voorstelling/5": 400'), {
        data: "Uitvoering vrijdag 1 feb 20:00 heeft nog 2 reserveringen",
      }),
    );
    const { wrapper } = mountEdit();
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(wrapper.text()).toContain("heeft nog 2 reserveringen");
    expect(nuxt.router.push).not.toHaveBeenCalled();
  });
});

describe("pagina verlaten", () => {
  /** de route-guard die Edit registreert, aangeroepen zoals vue-router dat doet; geeft door wat next() kreeg */
  function verlaten() {
    const guard = (onBeforeRouteLeave as unknown as Mock).mock.calls[0]![0];
    const next = vi.fn();
    guard({}, {}, next);
    return next.mock.calls[0];
  }

  it("mag zonder wijzigingen zonder vragen", () => {
    const vraag = vi.fn();
    vi.stubGlobal("confirm", vraag);
    mountEdit();
    expect(verlaten()).toEqual([]);
    expect(vraag).not.toHaveBeenCalled();
  });

  it("vraagt na een wijziging om bevestiging en blijft als je annuleert", async () => {
    vi.stubGlobal("confirm", () => false);
    const { voorstelling } = mountEdit();
    voorstelling.title = "De Notenkraker (herzien)";
    await flushPromises();
    expect(verlaten()).toEqual([false]);
  });

  it("mag na opslaan weer zonder vragen", async () => {
    const vraag = vi.fn();
    vi.stubGlobal("confirm", vraag);
    nuxt.api.put.mockResolvedValue({});
    const { wrapper, voorstelling } = mountEdit();
    voorstelling.title = "De Notenkraker (herzien)";
    await flushPromises();
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(verlaten()).toEqual([]);
    expect(vraag).not.toHaveBeenCalled();
  });
});

describe("één uitvoering bewerken", () => {
  it("zet de deur een half uur voor de aanvang open", async () => {
    const uitvoering = reactive(new Uitvoering({ aanvang: premiere, deur_open: premiere })) as Uitvoering;
    wrapper = mount(EditUitvoering, { props: { uitvoering, deletable: false }, global: mountOptions() });

    await wrapper.findAllComponents(InputDate)[0]!.find("input").setValue("2030-02-01T19:30");

    expect(uitvoering.deur_open).toEqual(new Date(2030, 1, 1, 19, 0));
  });

  it("toont een datum/tijd in het formaat van het invoerveld", () => {
    wrapper = mount(InputDate, { props: { modelValue: premiere, type: "datetime-local" }, global: mountOptions() });
    expect((wrapper.find("input").element as HTMLInputElement).value).toBe(format(premiere, "yyyy-MM-dd'T'HH:mm"));
  });
});
