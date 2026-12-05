// @vitest-environment jsdom
/**
 * Reserveringsdetails (Details.vue) en de pagina's na het betalen
 * (betalen, done, betaald).
 *
 * Echt: de componenten, de modellen en useAuth. Nep: Vuetify (stubs), useAPI
 * (vaste antwoorden), de router en navigateTo (houden bij waarheen).
 */
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { nuxtGlobals } from "./helpers/vue";
import { mountOptions } from "./helpers/mount";
import Details from "~/components/Details.vue";
import Betalen from "~/pages/reserveren/[id]/betalen.vue";
import Done from "~/pages/reserveren/[id]/done.vue";
import Betaald from "~/pages/reserveren/[id]/betaald.vue";

const volwassene = { id: "1", description: "volwassenen", prijs: 10 };

/** een reservering zoals de API hem geeft: 2 kaarten voor De Notenkraker */
const reservering = (extra = {}) => ({
  id: "r1",
  naam: "Anna",
  email: "anna@mail.example",
  uitvoering: { id: 11, aanvang: "2030-02-01T19:00:00Z", voorstelling: { title: "De Notenkraker" } },
  tickets: [{ id: 1, prijs: volwassene, aantal: 2, aantalBetaald: 2 }],
  payments: [],
  logs: [],
  saldo: 0,
  ...extra,
});

let nuxt: ReturnType<typeof nuxtGlobals>;
let wrapper: VueWrapper | undefined;

beforeEach(() => {
  localStorage.clear();
  nuxt = nuxtGlobals({ route: { params: { id: "r1" }, query: {} } });
});

afterEach(() => wrapper?.unmount());

async function mountDetails(data = reservering()) {
  nuxt.api.get.mockResolvedValue(data);
  wrapper = mount(Details, { global: mountOptions() });
  await flushPromises();
  return wrapper;
}

/** ingelogd met deze rol */
const inloggen = (role: string) => localStorage.setItem("user", JSON.stringify({ id: "u1", role }));

const knoppen = (w: VueWrapper) => w.findAll("button").map((b) => b.text());

describe("Details", () => {
  it("haalt de reservering op en toont naam, voorstelling en kaarten", async () => {
    const w = await mountDetails();
    expect(nuxt.api.get).toHaveBeenCalledWith("/reservering/r1", { params: { include: ["tickets"] } });
    expect(w.text()).toContain("Anna");
    expect(w.text()).toContain("De Notenkraker");
    expect(w.text()).toContain("2 × volwassenen");
    expect(w.text()).toContain(formatMoney(20)); // 2 × €10
  });

  it("gaat naar 'niet gevonden' als de reservering niet bestaat", async () => {
    nuxt.api.get.mockRejectedValue(new Error("404"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    wrapper = mount(Details, { global: mountOptions() });
    await flushPromises();
    expect(nuxt.router.replace).toHaveBeenCalledWith({ name: "not-found", params: { id: "r1" } });
  });

  it("biedt bij een openstaand bedrag 'Betalen' aan", async () => {
    const w = await mountDetails(reservering({ saldo: -10 }));
    expect(w.text()).toContain("Nog te betalen");
    expect(knoppen(w)).toContain("Betalen");
  });

  it.each([
    { teruggeefbaar: true, uitleg: "Het bedrag zal z.s.m. teruggestort worden" },
    { teruggeefbaar: false, uitleg: "Het bedrag zal teruggestort worden zodra de kaarten opnieuw verkocht zijn" },
  ])("legt bij een tegoed uit wanneer het geld terugkomt (teruggeefbaar: $teruggeefbaar)", async ({ teruggeefbaar, uitleg }) => {
    const w = await mountDetails(reservering({ saldo: 10, teruggeefbaar }));
    expect(w.text()).toContain("Tegoed");
    expect(w.text()).toContain(uitleg);
  });

  it("de kassa kan de kaarten innemen", async () => {
    inloggen("kassa");
    nuxt.api.put.mockResolvedValue({ ingenomen: "2030-02-01T19:30:00Z" });
    const w = await mountDetails();

    await w.findAll("button").find((b) => b.text() === "Gezien bij kassa")!.trigger("click");
    await flushPromises();

    expect(nuxt.api.put).toHaveBeenCalledWith("/reservering/r1/ingenomen", { ingenomen: expect.any(Date) });
    expect(w.text()).toContain("ingenomen op");
    expect(knoppen(w)).not.toContain("Wijzigen");
  });

  describe("betalingen en voortgang", () => {
    const metGeschiedenis = () =>
      reservering({
        payments: [{ id: 5, description: "2x volwassenen", status: "paid", amount: 20, paidAt: "2030-01-10T12:00:00Z" }],
        logs: [{ id: 7, message: "Status 2x volwassenen: €20.00: paid", created_at: "2030-01-10T12:00:00Z" }],
      });

    it.each([{ role: "admin" }, { role: "kassa" }])("$role ziet ze, met de status in het Nederlands", async ({ role }) => {
      inloggen(role);
      const w = await mountDetails(metGeschiedenis());
      expect(nuxt.api.get).toHaveBeenCalledWith("/reservering/r1", {
        params: { include: ["tickets", "payments", "logs"] },
      });
      expect(w.text()).toContain("Betalingen");
      expect(w.text()).toContain("Betaald");
      expect(w.text()).toContain("Betaald: 2x volwassenen: €20.00");
      expect(w.text()).not.toContain("paid");
    });

    it.each([{ role: "bezoeker" }, { role: "speler" }])("een $role ziet ze niet", async ({ role }) => {
      if (role !== "bezoeker") inloggen(role);
      const w = await mountDetails(metGeschiedenis());
      expect(w.text()).not.toContain("Betalingen");
      expect(w.text()).not.toContain("Voortgang");
    });
  });

  it("voor de kassa staat 'Gezien bij kassa' direct onder de QR-code, met naam en aantal kaarten (niet scrollen na het scannen)", async () => {
    inloggen("kassa");
    const w = await mountDetails();
    const kassa = w.find(".qr + .kassa-panel");
    expect(kassa.exists()).toBe(true);
    expect(kassa.text()).toContain("Anna · 2 kaarten");
    expect(kassa.find("button").text()).toBe("Gezien bij kassa");
  });

  it("een al ingenomen kaart: de kassa ziet daar de waarschuwing in plaats van de knop", async () => {
    inloggen("kassa");
    const w = await mountDetails(reservering({ ingenomen: "2030-02-01T19:30:00Z" }));
    const kassa = w.find(".qr + .kassa-panel");
    expect(kassa.text()).toContain("ingenomen op");
    expect(knoppen(w)).not.toContain("Gezien bij kassa");
  });

  it("een bezoeker kan geen kaarten innemen", async () => {
    const w = await mountDetails();
    expect(knoppen(w)).not.toContain("Gezien bij kassa");
  });
});

describe("pagina betalen", () => {
  it("stuurt door naar Mollie als er betaald moet worden", async () => {
    nuxt.api.post.mockResolvedValue({ paymentUrl: "https://www.mollie.com/checkout/abc" });
    wrapper = mount(Betalen, { global: mountOptions() });
    await flushPromises();
    expect(nuxt.api.post).toHaveBeenCalledWith("/reservering/r1/newPayment", {});
    expect(nuxt.navigatedTo).toEqual(["https://www.mollie.com/checkout/abc"]);
  });

  it("vervangt zichzelf in de geschiedenis: 'terug' vanuit Mollie vraagt niet opnieuw een betaling aan", async () => {
    nuxt.api.post.mockResolvedValue({ paymentUrl: "https://www.mollie.com/checkout/abc" });
    wrapper = mount(Betalen, { global: mountOptions() });
    await flushPromises();
    expect(nuxt.navigateOptions).toEqual([{ external: true, replace: true }]);
  });

  it("gaat naar 'betaald' als er niets meer te betalen is", async () => {
    nuxt.api.post.mockResolvedValue({});
    wrapper = mount(Betalen, { global: mountOptions() });
    await flushPromises();
    expect(nuxt.router.push).toHaveBeenCalledWith({ name: "reserveren-id-betaald", params: { id: "r1" } });
  });
});

describe("pagina done (terug van Mollie)", () => {
  it("gaat naar 'geslaagd' als de betaling gelukt is", async () => {
    nuxt.api.get.mockResolvedValue({ status: "paid" });
    wrapper = mount(Done, { global: mountOptions() });
    await flushPromises();
    expect(nuxt.router.push).toHaveBeenCalledWith({ name: "reserveren-id-geslaagd", params: { id: "r1" } });
  });

  it("gaat naar 'mislukt' bij een andere status", async () => {
    nuxt.api.get.mockResolvedValue({ status: "expired" });
    wrapper = mount(Done, { global: mountOptions() });
    await flushPromises();
    expect(nuxt.router.push).toHaveBeenCalledWith({ name: "reserveren-id-mislukt", params: { id: "r1" } });
  });
});

describe("pagina betaald", () => {
  it("verstuurt de kaarten opnieuw", async () => {
    nuxt.api.get.mockResolvedValueOnce(reservering()).mockResolvedValueOnce("OK");
    wrapper = mount(Betaald, { global: mountOptions() });
    await flushPromises();

    await wrapper.findAll("button").find((b) => b.text() === "Opnieuw versturen")!.trigger("click");
    await flushPromises();

    expect(nuxt.api.get).toHaveBeenLastCalledWith("/reservering/r1/resend");
    expect(nuxt.router.push).toHaveBeenCalledWith({ name: "reserveren-id-done", params: { id: "r1" } });
  });
});
