// @vitest-environment jsdom
/**
 * Kaarten kiezen: TicketAmount (min/plus), TicketSaldo (bedragen) en Ticket
 * (wie welke prijs mag bestellen, en hoeveel).
 *
 * Echt: de componenten, de modellen en useAuth. Nep: Vuetify (stubs uit
 * helpers/ui; een knop is een <button>).
 */
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { nuxtGlobals } from "./helpers/vue";
import { mountOptions } from "./helpers/mount";
import TicketAmount from "~/components/TicketAmount.vue";
import TicketSaldo from "~/components/TicketSaldo.vue";
import TicketComponent from "~/components/Ticket.vue";
import { Reservering, Ticket } from "~/models";

const volwassene = { id: "1", description: "volwassenen", prijs: 10 };
const vrijkaartje = { id: "3", description: "vrijkaartje", prijs: 0, role: "speler" };

const global = mountOptions();

beforeEach(() => {
  localStorage.clear();
  nuxtGlobals();
});

/** de getoonde bedragen, zonder opmaak-spaties */
const tekst = (wrapper: { text(): string }) => wrapper.text().replace(/\s+/g, " ");

/** ingelogd als speler (mag vrijkaartjes uitgeven) */
function alsSpeler() {
  localStorage.setItem("user", JSON.stringify({ id: "u1", role: "speler" }));
}

describe("TicketAmount", () => {
  const mountAmount = (modelValue: number, max = 8) =>
    mount(TicketAmount, { props: { modelValue, max }, global });

  it("verhoogt en verlaagt het aantal", async () => {
    const wrapper = mountAmount(2);
    await wrapper.find(".increment").trigger("click");
    await wrapper.find(".decrement").trigger("click");
    await wrapper.find(".decrement").trigger("click");
    expect(wrapper.emitted("update:modelValue")).toEqual([[3], [1], [1]]);
  });

  it("kan niet onder nul", () => {
    expect(mountAmount(0).find(".decrement").attributes("disabled")).toBeDefined();
  });

  it("kan niet boven het maximum", () => {
    expect(mountAmount(8, 8).find(".increment").attributes("disabled")).toBeDefined();
  });
});

describe("TicketSaldo", () => {
  it("toont alleen het totaal als er nog niets betaald is", () => {
    const ticket = new Ticket({ prijs: volwassene, aantal: 2 });
    expect(tekst(mount(TicketSaldo, { props: { ticket }, global }))).toBe("€ 20,00"); // 2 × €10
  });

  it("toont betaald en het restant", () => {
    // 3 kaarten, 1 betaald: nog €20 te betalen
    const ticket = new Ticket({ prijs: volwassene, aantal: 3, aantalBetaald: 1 });
    const regels = mount(TicketSaldo, { props: { ticket }, global })
      .findAll(".ticket-summary > div")
      .map((r) => tekst(r).trim());
    expect(regels).toEqual(["€ 30,00", "betaald € 10,00 · te betalen € 20,00"]);
  });

  it("noemt bij een volledig betaalde regel geen restant", () => {
    const ticket = new Ticket({ prijs: volwassene, aantal: 2, aantalBetaald: 2 });
    const payment = mount(TicketSaldo, { props: { ticket }, global }).find(".ticket-summary__payment");
    expect(tekst(payment).trim()).toBe("betaald € 20,00"); // 2 × €10
  });

  it("noemt een negatief restant 'te ontvangen'", () => {
    // 1 kaart over van 2 betaalde: €10 terug
    const ticket = new Ticket({ prijs: volwassene, aantal: 1, aantalBetaald: 2 });
    expect(tekst(mount(TicketSaldo, { props: { ticket }, global }))).toContain("te ontvangen € 10,00");
  });
});

describe("Ticket", () => {
  const mountTicket = (ticket: Ticket) =>
    mount(TicketComponent, { props: { ticket, reservering: new Reservering(), factor: 1, rules: [] }, global });

  it("toont een gewone prijs met maximaal 8 kaarten", () => {
    const wrapper = mountTicket(new Ticket({ prijs: volwassene, aantal: 0 }));
    expect(wrapper.findComponent(TicketAmount).props("max")).toBe(8);
  });

  it("verbergt vrijkaartjes voor een bezoeker", () => {
    const wrapper = mountTicket(new Ticket({ prijs: vrijkaartje, aantal: 0 }));
    expect(wrapper.html()).toBe("<!--v-if-->");
  });

  it("toont vrijkaartjes aan een speler", () => {
    alsSpeler();
    const wrapper = mountTicket(new Ticket({ prijs: vrijkaartje, aantal: 0 }));
    expect(wrapper.text()).toContain("vrijkaartje");
  });

  it("een bezoeker met eigen vrijkaartjes kan alleen omlaag", () => {
    const wrapper = mountTicket(new Ticket({ prijs: vrijkaartje, aantal: 2 }));
    expect(wrapper.findComponent(TicketAmount).props("max")).toBe(2);
  });

  it("past het aantal van het ticket aan", async () => {
    const ticket = new Ticket({ prijs: volwassene, aantal: 1 });
    const wrapper = mountTicket(ticket);
    await wrapper.find(".increment").trigger("click");
    expect(ticket.aantal).toBe(2);
  });

  it("haalt bij meer kaarten eerst kaarten uit de verkoop", async () => {
    // 3 kaarten, waarvan 2 te koop: getoond worden er 1
    const ticket = new Ticket({ prijs: volwassene, aantal: 3, aantalTekoop: 2 });
    const wrapper = mountTicket(ticket);
    await wrapper.find(".increment").trigger("click");
    await nextTick();
    // nu 2 gewenst: van de 2 te koop gaat er 1 uit de verkoop
    expect({ aantal: ticket.aantal, tekoop: ticket.aantalTekoop }).toEqual({ aantal: 3, tekoop: 1 });
  });
});
