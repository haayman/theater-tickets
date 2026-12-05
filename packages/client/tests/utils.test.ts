/** hulpfuncties in app/utils: weergave van bedragen en datums, en formulierregels */
import { formatBytes, formatDate, formatMoney } from "~/utils/filters";
import { formatDateList } from "~/utils/formatDateList";
import { email, match, required } from "~/utils/validation";
import { parseError } from "~/utils/parseError";
import { plainTextToHtml } from "~/utils/plainTextToHtml";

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

describe("formatDateList", () => {
  /** een voorstelling om 20:00 op die dag (maand als getal, 1 = januari) */
  const day = (year: number, month: number, date: number) => new Date(year, month - 1, date, 20, 0);

  it("geeft niets zonder speeldagen", () => {
    expect(formatDateList([])).toBe("");
  });

  it("toont één speeldag voluit, met weekdag", () => {
    expect(formatDateList([day(2026, 12, 21)])).toBe("maandag 21 december 2026");
  });

  it("noemt twee voorstellingen op dezelfde dag als één dag", () => {
    const middag = new Date(2026, 11, 21, 14, 30);
    expect(formatDateList([middag, day(2026, 12, 21)])).toBe("maandag 21 december 2026");
  });

  it("somt dagen in dezelfde maand op, ook als ze niet aaneensluiten", () => {
    expect(formatDateList([day(2026, 12, 30), day(2026, 12, 21), day(2026, 12, 22)])).toBe(
      "21, 22 en 30 december 2026",
    );
  });

  it("groepeert per maand en noemt het jaar alleen achter de laatste maand van dat jaar", () => {
    expect(formatDateList([day(2026, 11, 28), day(2026, 12, 5), day(2026, 12, 6)])).toBe(
      "28 november, 5 en 6 december 2026",
    );
    expect(formatDateList([day(2026, 12, 30), day(2027, 1, 2), day(2027, 1, 3)])).toBe(
      "30 december 2026, 2 en 3 januari 2027",
    );
  });
});

describe("plainTextToHtml (oude teksten in de rich-text-editor)", () => {
  // gewone tekst wordt alinea's; wat al HTML is blijft ongemoeid
  it.each([
    { tekst: "Eén regel", html: "<p>Eén regel</p>" },
    { tekst: "Alinea een\n\nAlinea twee", html: "<p>Alinea een</p><p>Alinea twee</p>" },
    { tekst: "Regel een\nRegel twee", html: "<p>Regel een<br>Regel twee</p>" },
    { tekst: "Kaarten < €10 & gratis", html: "<p>Kaarten &lt; €10 &amp; gratis</p>" },
    { tekst: "<p>Al <b>HTML</b></p>", html: "<p>Al <b>HTML</b></p>" },
    { tekst: "", html: "" },
  ])("'$tekst' wordt '$html'", ({ tekst, html }) => {
    expect(plainTextToHtml(tekst)).toBe(html);
  });
});
