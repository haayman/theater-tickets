// @vitest-environment jsdom
/**
 * Beheer: de lijst met reserveringen (BeheerReserveringenList).
 *
 * Echt: het component, de modellen, useAuth en de meldingenbus (useNotifyBus).
 * Nep: Vuetify (stubs; de tabel toont per reservering een rij met de
 * item-slots), useAPI (vaste antwoorden), de router en window.confirm.
 */
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { nuxtGlobals } from "./helpers/vue";
import { mountOptions } from "./helpers/mount";
import ReserveringenList from "~/components/beheer/ReserveringenList.vue";
import { Reservering } from "~/models";
import { useNotifyBus } from "~/composables/useNotifyBus";

const volwassene = { id: "1", description: "volwassenen", prijs: 10 };

let nuxt: ReturnType<typeof nuxtGlobals>;
let wrapper: VueWrapper | undefined;
let meldingen: { message: string; type?: string }[];

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("user", JSON.stringify({ id: "u1", role: "admin" }));
  nuxt = nuxtGlobals();
  meldingen = [];
  useNotifyBus.on((m) => {
    meldingen.push(m as { message: string; type?: string });
  });
});

afterEach(() => {
  wrapper?.unmount();
  useNotifyBus.reset();
});

/** een reservering zoals de beheerpagina hem krijgt */
function reservering(id: string, extra: Record<string, unknown> = {}) {
  return new Reservering({
    id,
    naam: `bezoeker ${id}`,
    email: `${id}@mail.example`,
    uitvoering: { id: 11, aanvang: "2030-02-01T19:00:00Z" },
    tickets: [{ id: 1, prijs: volwassene, aantal: 2 }],
    aantal: 2,
    ...extra,
  } as never);
}

function mountLijst(reserveringen: Reservering[], uitvoeringId: number | null = 11) {
  wrapper = mount(ReserveringenList, { props: { reserveringen, uitvoeringId }, global: mountOptions() });
  return wrapper;
}

/** klik op de knop met dit label (aria-label, de tooltip) in de rij van reservering `id` */
async function klikIcoon(w: VueWrapper, id: string, label: string) {
  // de lijst zet onzichtbare afbreekpunten (\u200B) in naam en e-mail
  const rij = w.findAll(".rij").find((r) => r.text().replaceAll("\u200B", "").includes(`${id}@mail`))!;
  await rij.find(`[aria-label='${label}']`).trigger("click");
  await flushPromises();
}

describe("overzicht", () => {
  it("telt hoeveel kaarten er al zijn ingenomen", () => {
    // 3 reserveringen van 2 kaarten, waarvan er 1 is ingenomen
    const w = mountLijst([reservering("a", { ingenomen: "2030-02-01T19:30:00Z" }), reservering("b"), reservering("c")]);
    expect(w.text()).toContain("2 van de 6 ingenomen");
  });

  it("toont de kolom voorstelling alleen in het overzicht van alle uitvoeringen", () => {
    expect(mountLijst([reservering("a")], 11).text()).not.toContain("Voorstelling");
    wrapper!.unmount();
    expect(mountLijst([reservering("a")], null).text()).toContain("Voorstelling");
  });

  it("opent de details als je op een reservering klikt", async () => {
    const w = mountLijst([reservering("a")]);
    await w.find(".rij").trigger("click");
    expect(nuxt.router.push).toHaveBeenCalledWith({ name: "reserveren-id-details", params: { id: "a" } });
  });

  it("toont niets zonder reserveringen", () => {
    expect(mountLijst([]).html()).toBe("<!--v-if-->");
  });
});

describe("acties van de beheerder", () => {
  it("toont bij de knoppen een tooltip in plaats van de kale browsertitel", () => {
    const w = mountLijst([reservering("a")]);
    expect(w.findAll(".kolom-actions [title]")).toHaveLength(0);
    expect(w.findAll(".kolom-actions .tooltip").map((tooltip) => tooltip.text())).toEqual([
      "Ticket opnieuw versturen",
      "Verwijderen",
    ]);
  });

  it("verstuurt de kaarten opnieuw", async () => {
    nuxt.api.get.mockResolvedValue("OK");
    const w = mountLijst([reservering("a")]);
    await klikIcoon(w, "a", "Ticket opnieuw versturen");
    expect(nuxt.api.get).toHaveBeenCalledWith("/reservering/a/resend");
    expect(meldingen.map((m) => m.message)).toEqual(["Ticket a@mail.example verzonden"]);
  });

  it("biedt een betalingsherinnering alleen aan bij een openstaand bedrag", () => {
    const w = mountLijst([reservering("a", { openstaandBedrag: 20 }), reservering("b")]);
    const herinneringen = w.findAll("[aria-label='Betalingsverzoek versturen']");
    expect(herinneringen).toHaveLength(1);
  });

  it("verwijdert na bevestiging en ververst de lijst", async () => {
    vi.stubGlobal("confirm", () => true);
    nuxt.api.del.mockResolvedValue({});
    const w = mountLijst([reservering("a")]);
    await klikIcoon(w, "a", "Verwijderen");
    expect(nuxt.api.del).toHaveBeenCalledWith("/reservering/a");
    expect(meldingen.map((m) => m.message)).toEqual(["Ticket a@mail.example verwijderd"]);
    expect(w.emitted("refresh")).toHaveLength(1);
  });

  it("meldt een fout bij verwijderen, en ververst dan niet", async () => {
    vi.stubGlobal("confirm", () => true);
    nuxt.api.del.mockRejectedValue(new Error("reservering is al ingenomen"));
    const w = mountLijst([reservering("a")]);
    await klikIcoon(w, "a", "Verwijderen");
    expect(meldingen).toEqual([
      { message: "Fout bij verwijderen ticket a@mail.example: Error: reservering is al ingenomen", type: "error" },
    ]);
    expect(w.emitted("refresh")).toBeUndefined();
  });

  it("een speler ziet geen beheeracties", () => {
    localStorage.setItem("user", JSON.stringify({ id: "u2", role: "speler" }));
    const w = mountLijst([reservering("a", { openstaandBedrag: 20 })]);
    expect(w.findAll(".kolom-actions [aria-label]")).toHaveLength(0);
  });
});
