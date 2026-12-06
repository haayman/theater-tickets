/**
 * Modellen in app/models: omzetten van API-data en terug (serialize), en de
 * afgeleide waarden die de schermen tonen.
 */
import { addDays, subDays } from "date-fns";
import { Payment, Prijs, Reservering, Ticket, Uitvoering, User, Voorstelling } from "~/models";
import { Role } from "~/models/Role";

const volwassene = { id: "1", description: "volwassenen", prijs: 10 };

describe("Prijs", () => {
  it("zet een prijs uit de API (soms tekst) om naar een getal", () => {
    expect(new Prijs({ ...volwassene, prijs: "7.50" as unknown as number }).prijs).toBe(7.5);
  });

  it("heeft zonder rol null als rol (voor iedereen te bestellen)", () => {
    expect(new Prijs(volwassene).role).toBeNull();
  });

  it("toont de omschrijving", () => {
    expect(`${new Prijs(volwassene)}`).toBe("volwassenen");
  });
});

describe("Ticket", () => {
  /** 3 kaarten van €10, waarvan er 1 betaald is */
  const ticket = () => new Ticket({ prijs: volwassene, aantal: 3, aantalBetaald: 1 });

  it("rekent totaal, betaald en nog te betalen uit", () => {
    const t = ticket();
    expect(t.totaal).toBe(30); // 3 × €10
    expect(t.betaald).toBe(10); // 1 × €10
    expect(t.tebetalen).toBe(20); // 30 - 10
  });

  it("telt kaarten die te koop staan niet mee in het nieuwe aantal", () => {
    const t = new Ticket({ prijs: volwassene, aantal: 3, aantalTekoop: 1 });
    expect(t.newAantal).toBe(2);
  });

  it("haalt bij meer kaarten eerst de kaarten uit de verkoop", () => {
    const t = new Ticket({ prijs: volwassene, aantal: 3, aantalTekoop: 2 });
    t.newAantal = 1;
    // van de 2 te koop gaat er 1 uit de verkoop; totaal 1 + 1 te koop
    expect({ aantal: t.aantal, aantalTekoop: t.aantalTekoop }).toEqual({ aantal: 2, aantalTekoop: 1 });
  });

  it.each([
    { omschrijving: "zonder bijzonderheden", extra: {}, tekst: "3 x volwassenen: €30.00" },
    { omschrijving: "met kaarten te koop", extra: { aantalTekoop: 1 }, tekst: "3 x volwassenen: €30.00 waarvan 1 te koop" },
    {
      omschrijving: "met terugbetaling",
      extra: { aantalTerugbetalen: 2 },
      tekst: "3 x volwassenen: €30.00 waarvan 2 wacht op terugbetaling",
    },
    {
      omschrijving: "met allebei",
      extra: { aantalTekoop: 1, aantalTerugbetalen: 1 },
      tekst: "3 x volwassenen: €30.00 waarvan 1 te koop en 1 wacht op terugbetaling",
    },
  ])("beschrijft de kaarten $omschrijving", ({ extra, tekst }) => {
    expect(`${new Ticket({ prijs: volwassene, aantal: 3, ...extra })}`).toBe(tekst);
  });

  it("stuurt naar de API alleen het prijs-id en het aantal", () => {
    expect(ticket().serialize()).toEqual({ prijs: { id: "1" }, aantal: 3 });
  });
});

describe("Reservering", () => {
  const uitvoering = { id: 7, aanvang: "2030-02-01T20:00:00Z", voorstelling: { title: "De Notenkraker" } };

  it("heeft zonder API-data lege standaardwaarden", () => {
    const r = new Reservering();
    expect({ id: r.id, naam: r.naam, tickets: r.tickets, uitvoering: r.uitvoering }).toEqual({
      id: null,
      naam: "",
      tickets: [],
      uitvoering: null,
    });
  });

  it("onthoudt het id van de uitvoering", () => {
    const r = new Reservering({ uitvoering } as never);
    expect(r.uitvoering_id).toBe(7);
  });

  it("stuurt een nieuwe reservering zonder id naar de API", () => {
    const r = new Reservering({ naam: "Anna", email: "anna@mail.example", uitvoering, tickets: [] } as never);
    expect(r.serialize()).not.toHaveProperty("id");
    expect(r.serialize()).toMatchObject({ naam: "Anna", email: "anna@mail.example", uitvoering: 7, tickets: [] });
  });

  it("stuurt een bestaande reservering met id en tickets naar de API", () => {
    const r = new Reservering({
      id: "r1",
      uitvoering,
      tickets: [{ prijs: volwassene, aantal: 2 }],
    } as never);
    expect(r.serialize()).toMatchObject({ id: "r1", tickets: [{ prijs: { id: "1" }, aantal: 2 }] });
  });
});

describe("Uitvoering", () => {
  it("is verkoopbaar zolang de aanvang in de toekomst ligt", () => {
    expect(new Uitvoering({ aanvang: addDays(new Date(), 1) }).verkoopbaar).toBe(true);
    expect(new Uitvoering({ aanvang: subDays(new Date(), 1) }).verkoopbaar).toBe(false);
  });

  it("toont titel en datum in het Nederlands", () => {
    const u = new Uitvoering({ aanvang: new Date(2030, 1, 1, 20), voorstelling: { title: "De Notenkraker" } });
    expect(u.toString()).toContain("De Notenkraker vrijdag 1 februari 2030");
  });

  it("zet aantallen uit de API (soms tekst) om naar getallen", () => {
    const u = new Uitvoering({ aantal_plaatsen: "40", vrije_plaatsen: "12" });
    expect({ aantal: u.aantal_plaatsen, vrij: u.vrije_plaatsen }).toEqual({ aantal: 40, vrij: 12 });
  });

  it("stuurt alleen de bewerkbare velden naar de API", () => {
    const aanvang = new Date(2030, 1, 1, 20);
    const u = new Uitvoering({ id: 3, aanvang, deur_open: aanvang, aantal_plaatsen: 40, gereserveerd: 5 });
    expect(Object.keys(u.serialize()).sort()).toEqual(["aantal_plaatsen", "aanvang", "deur_open", "extra_text", "id"]);
  });
});

describe("Voorstelling", () => {
  it("maakt van de uitvoeringen en prijzen modellen", () => {
    const v = new Voorstelling({ uitvoeringen: [{ id: 1 }], prijzen: [volwassene] });
    expect(v.uitvoeringen[0]).toBeInstanceOf(Uitvoering);
    expect(v.prijzen[0]).toBeInstanceOf(Prijs);
  });

  it("stuurt een nieuwe voorstelling zonder id naar de API", () => {
    expect(new Voorstelling({ title: "t" }).serialize()).not.toHaveProperty("id");
  });
});

describe("User", () => {
  it("is zonder rol een speler", () => {
    expect(new User().role).toBe("speler");
  });

  // een beheerder mag alles wat een speler mag; de kassa alleen kassa-dingen
  it.each([
    { rol: "admin", vereist: "admin", mag: true },
    { rol: "admin", vereist: "speler", mag: true },
    { rol: "admin", vereist: "kassa", mag: false },
    { rol: "speler", vereist: "speler", mag: true },
    { rol: "speler", vereist: "admin", mag: false },
    { rol: "kassa", vereist: "kassa", mag: true },
    { rol: "kassa", vereist: Role.SPELER, mag: false },
    { rol: "speler", vereist: true, mag: true },
  ])("$rol mag bij vereiste '$vereist': $mag", ({ rol, vereist, mag }) => {
    expect(!!new User({ role: rol }).isAuthorised(vereist)).toBe(mag);
  });

  it("stuurt het wachtwoord alleen mee als het is ingevuld", () => {
    expect(new User({ username: "u" }).toJSON()).not.toHaveProperty("password");
    const wachtwoord = crypto.randomUUID();
    expect(new User({ password: wachtwoord }).toJSON()).toMatchObject({ password: wachtwoord });
  });
});

describe("Payment", () => {
  it("zet bedragen en de betaaldatum om", () => {
    const p = new Payment({ amount: "20.00", amountRefunded: "0", paidAt: "2030-02-01T10:00:00Z" } as never);
    expect({ amount: p.amount, refunded: p.amountRefunded, paidAt: p.paidAt }).toEqual({
      amount: 20,
      refunded: 0,
      paidAt: new Date("2030-02-01T10:00:00Z"),
    });
  });

  it("heeft zonder betaaldatum null", () => {
    expect(new Payment({ amount: 1 } as never).paidAt).toBeNull();
  });
});
