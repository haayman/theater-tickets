/** hulpfuncties in app/utils: weergave van bedragen en datums, en formulierregels */
import { formatBytes, formatDate, formatMoney } from "~/utils/filters";
import { email, match, required } from "~/utils/validation";
import { parseError } from "~/utils/parseError";

describe("formatMoney", () => {
  it("toont een bedrag in euro's, Nederlandse notatie", () => {
    // Intl gebruikt een vaste spatie tussen € en het bedrag
    expect(formatMoney(7.5).replace(/\s/g, " ")).toBe("€ 7,50");
  });

  it("zet tekst om naar een getal en toont niets-ingevuld als € 0,00", () => {
    expect(formatMoney("12").replace(/\s/g, " ")).toBe("€ 12,00");
    expect(formatMoney(undefined).replace(/\s/g, " ")).toBe("€ 0,00");
  });
});

describe("formatBytes", () => {
  it.each([
    { bytes: 0, tekst: "0 Bytes" },
    { bytes: 1024, tekst: "1,00 KB" },
    { bytes: 1.5 * 1024 * 1024, tekst: "1,50 MB" },
  ])("$bytes bytes is $tekst", ({ bytes, tekst }) => {
    expect(formatBytes(bytes)).toBe(tekst);
  });
});

describe("formatDate", () => {
  const datum = new Date(2030, 1, 1, 20, 15);

  it("toont een datum met het gevraagde formaat, in het Nederlands", () => {
    expect(formatDate(datum, "EEEE d MMMM yyyy")).toBe("vrijdag 1 februari 2030");
  });

  it("accepteert ook een datum als tekst", () => {
    expect(formatDate(datum.toISOString(), "HH:mm")).toBe("20:15");
  });

  it("toont niets zonder datum", () => {
    expect(formatDate(null)).toBe("");
  });
});

describe("formulierregels", () => {
  it("required: lege tekst of 0 is niet goed", () => {
    expect(required("")).toBe("Dit veld is verplicht");
    expect(required(0 as unknown as string)).toBe("Dit veld is verplicht");
    expect(required("Anna")).toBe(true);
  });

  it("email: leeg mag (daarvoor is required), een ongeldig adres niet", () => {
    expect(email("")).toBe(true);
    expect(email("anna@mail.example")).toBe(true);
    expect(email("geen-adres")).toBe("Vul een geldig e-mailadres in");
  });

  it("match: controleert tegen een patroon met een eigen melding", () => {
    const postcode = match(/^\d{4} ?[A-Z]{2}$/, "Ongeldige postcode");
    expect(postcode("7411 AB")).toBe(true);
    expect(postcode("abc")).toBe("Ongeldige postcode");
  });
});

describe("parseError", () => {
  /** zo gooit ofetch een fout: technische message, het antwoord van de API in data */
  const fetchError = (data: unknown) =>
    Object.assign(new Error('[GET] "/api/user/u1": 403 Forbidden'), { data, response: { status: 403 } });

  it("geeft de tekst van de API (platte tekst)", () => {
    expect(parseError(fetchError("invalid hash"))).toBe("invalid hash");
  });

  it("geeft de melding van de API (JSON met message)", () => {
    expect(parseError(fetchError({ message: "Onbekende gebruiker of wachtwoord" }))).toBe(
      "Onbekende gebruiker of wachtwoord",
    );
  });

  it("valt terug op de foutmelding zelf als de API niets meegeeft", () => {
    expect(parseError(new Error("Failed to fetch"))).toBe("Failed to fetch");
  });
});
