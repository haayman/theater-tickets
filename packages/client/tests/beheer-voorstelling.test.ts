// @vitest-environment jsdom
/**
 * Beheer: een voorstelling bewerken (BeheerVoorstellingEdit) met prijzen en
 * uitvoeringen (BeheerVoorstellingEditUitvoering, TimeField).
 *
 * Echt: de componenten en de modellen. Nep: Vuetify (stubs; een select is een
 * <select>), useAPI (vaste antwoorden), de router en window.confirm.
 */
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import type { Mock } from "vitest";
import { reactive } from "vue";
import { nuxtGlobals } from "./helpers/vue";
import { mountOptions } from "./helpers/mount";
import Edit from "~/components/beheer/voorstelling/Edit.vue";
import EditUitvoering from "~/components/beheer/voorstelling/EditUitvoering.vue";
import TimeField from "~/components/TimeField.vue";
import RichTextEditor from "~/components/RichTextEditor.vue";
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


describe("prijzen", () => {
  it("voegt een nieuwe prijs toe, op volgorde van hoog naar laag", async () => {
    const { wrapper, voorstelling } = mountEdit();
    const nieuw = wrapper.find(".prijs-row.edit-rows__new");
    const [omschrijving, bedrag] = nieuw.findAll("input");
    await omschrijving!.setValue("studenten");
    await bedrag!.setValue("7.5");
    await wrapper.find("[aria-label='Prijs toevoegen']").trigger("click");

    expect(prijzen(voorstelling)).toEqual([
      ["volwassenen", 10],
      ["studenten", 7.5],
      ["kinderen", 5],
    ]);
  });

  it("vraagt bevestiging voor het verwijderen van een bestaande prijs", async () => {
    vi.stubGlobal("confirm", () => false);
    const { wrapper, voorstelling } = mountEdit();
    await wrapper.find("[aria-label='Prijs verwijderen']").trigger("click");
    expect(voorstelling.prijzen).toHaveLength(2);
  });

  it("verwijdert een bestaande prijs na bevestiging", async () => {
    vi.stubGlobal("confirm", () => true);
    const { wrapper, voorstelling } = mountEdit();
    await wrapper.find("[aria-label='Prijs verwijderen']").trigger("click");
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
  function mountUitvoering() {
    const uitvoering = reactive(
      new Uitvoering({ aanvang: premiere, deur_open: new Date(2030, 1, 1, 19, 30) }),
    ) as Uitvoering;
    wrapper = mount(EditUitvoering, { props: { uitvoering, deletable: false }, global: mountOptions() });
    return { wrapper, uitvoering };
  }

  /** het tijdveld met dit label */
  const tijdveld = (w: VueWrapper, label: string) => w.findAll("label").find((veld) => veld.text().startsWith(label))!.find("input");

  it("zet de deur een half uur voor een nieuwe aanvang open", async () => {
    const { wrapper, uitvoering } = mountUitvoering();
    await tijdveld(wrapper, "Aanvang").setValue("19:30");
    await flushPromises();
    expect(uitvoering.aanvang).toEqual(new Date(2030, 1, 1, 19, 30));
    expect(uitvoering.deur_open).toEqual(new Date(2030, 1, 1, 19, 0));
  });

  it("verzet bij een andere datum de aanvang, met dezelfde tijd", async () => {
    const { wrapper, uitvoering } = mountUitvoering();
    await wrapper.find(".v-date-input input").setValue("2030-03-05");
    await wrapper.find(".v-date-input input").trigger("change");
    await flushPromises();
    expect(uitvoering.aanvang).toEqual(new Date(2030, 2, 5, 20, 0));
    expect(uitvoering.deur_open).toEqual(new Date(2030, 2, 5, 19, 30));
  });

  it("toont de speeldag voluit onder de datum", () => {
    const { wrapper } = mountUitvoering();
    expect(wrapper.find(".v-date-input .hint").text()).toBe("vrijdag 1 februari 2030");
  });
});

describe("tijdveld (TimeField)", () => {
  function mountTijd() {
    const tijden: Date[] = [];
    wrapper = mount(TimeField, {
      props: { modelValue: premiere, label: "Aanvang", "onUpdate:modelValue": (tijd: Date) => tijden.push(tijd) },
      global: mountOptions(),
    });
    return { wrapper, tijden };
  }

  it("toont de tijd in 24-uursnotatie", () => {
    const { wrapper } = mountTijd();
    expect((wrapper.find("input").element as HTMLInputElement).value).toBe("20:00");
  });

  // ook met een punt en zonder voorloopnul; de datum blijft dezelfde
  it.each([
    { invoer: "20.15", tijd: new Date(2030, 1, 1, 20, 15) },
    { invoer: "9:05", tijd: new Date(2030, 1, 1, 9, 5) },
  ])("'$invoer' wordt de nieuwe tijd", async ({ invoer, tijd }) => {
    const { wrapper, tijden } = mountTijd();
    await wrapper.find("input").setValue(invoer);
    expect(tijden.at(-1)).toEqual(tijd);
  });

  it("toont de tijd na het typen netjes", async () => {
    const { wrapper } = mountTijd();
    await wrapper.find("input").setValue("9.30");
    await wrapper.findComponent({ name: "VTextField" }).vm.$emit("blur");
    expect((wrapper.find("input").element as HTMLInputElement).value).toBe("09:30");
  });

  it("past tijdens het typen niets aan zolang het geen tijd is", async () => {
    const { wrapper, tijden } = mountTijd();
    await wrapper.find("input").setValue("2");
    await wrapper.find("input").setValue("25:00");
    expect(tijden).toEqual([]);
  });
});

describe("tekst met opmaak (RichTextEditor)", () => {
  function mountEditor(modelValue: string) {
    const updates: string[] = [];
    wrapper = mount(RichTextEditor, {
      props: { modelValue, label: "Omschrijving", "onUpdate:modelValue": (html: string | undefined) => updates.push(html ?? "") },
      global: mountOptions(),
    });
    return { wrapper, updates };
  }

  it("toont een oudere, gewone tekst in alinea's", async () => {
    const { wrapper } = mountEditor("Eerste alinea\n\nTweede alinea");
    await flushPromises();
    expect(wrapper.findAll(".tiptap p").map((alinea) => alinea.text())).toEqual(["Eerste alinea", "Tweede alinea"]);
  });

  it("geeft de tekst met opmaak terug als html", async () => {
    const { wrapper, updates } = mountEditor("<p>Kerstvoorstelling</p>");
    await flushPromises();
    await wrapper.find("[aria-label='Opsomming']").trigger("click");
    expect(updates.at(-1)).toBe("<ul><li><p>Kerstvoorstelling</p></li></ul>");
  });

  it("geeft een lege tekst terug als leeg, niet als een lege alinea", async () => {
    const { wrapper, updates } = mountEditor("<p>weg</p>");
    await flushPromises();
    const editor = wrapper.findComponent({ name: "EditorContent" }).props("editor");
    editor.commands.clearContent(true);
    expect(updates.at(-1)).toBe("");
  });
});
