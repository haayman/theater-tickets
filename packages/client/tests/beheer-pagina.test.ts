// @vitest-environment jsdom
/**
 * Beheerpagina's: gebruikers (overzicht, nieuw, wijzigen) en een mail aan de
 * bezoekers van uitvoeringen.
 *
 * Echt: de pagina's, de modellen en useAuth (ingelogd als beheerder).
 * Nep: Vuetify (stubs), useAPI (vaste antwoorden),
 * de router en window.confirm.
 */
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { nuxtGlobals } from "./helpers/vue";
import { mountOptions } from "./helpers/mount";
import Gebruikers from "~/pages/beheer/gebruiker/index.vue";
import NieuweGebruiker from "~/pages/beheer/gebruiker/create.vue";
import Gebruiker from "~/pages/beheer/gebruiker/[id].vue";
import Mail from "~/pages/beheer/mail.vue";

let nuxt: ReturnType<typeof nuxtGlobals>;
let wrapper: VueWrapper | undefined;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("user", JSON.stringify({ id: "admin", role: "admin" }));
  nuxt = nuxtGlobals({ route: { params: { id: "u2" }, query: {} } });
});

afterEach(() => wrapper?.unmount());

/** zo gooit ofetch een fout: technische message, de tekst van de API in data */
const fetchError = (data: string) => Object.assign(new Error("[POST] /api/...: 400"), { data });

async function mountPagina(pagina: unknown) {
  wrapper = mount(pagina as never, { global: mountOptions() });
  await flushPromises();
  return wrapper;
}

/** vul de tekstvelden met dit label in */
async function invullen(w: VueWrapper, waarden: Record<string, string>) {
  for (const veld of w.findAll(".v-text-field")) {
    const label = veld.text().replace(/\s+/g, " ").trim();
    if (label in waarden) await veld.find("input").setValue(waarden[label]);
  }
}

const anna = { id: "u2", username: "anna", name: "Anna", email: "anna@mail.example", role: "speler" };

describe("gebruikers: overzicht", () => {
  it("toont alle gebruikers", async () => {
    nuxt.api.get.mockResolvedValue([anna, { id: "u3", username: "bert", name: "Bert", role: "kassa" }]);
    const w = await mountPagina(Gebruikers);
    expect(nuxt.api.get).toHaveBeenCalledWith("/user");
    expect(w.findAll(".user-row__name").map((naam) => naam.text())).toEqual(["Anna", "Bert"]);
    expect(w.findAll(".user-row__role").map((rol) => rol.text())).toEqual(["Speler", "Kassa"]);
  });

  it("verwijdert een gebruiker na bevestiging", async () => {
    vi.stubGlobal("confirm", () => true);
    nuxt.api.get.mockResolvedValue([anna]);
    nuxt.api.del.mockResolvedValue({});
    const w = await mountPagina(Gebruikers);

    await w.find("button[aria-label='Verwijderen']").trigger("click");
    await flushPromises();

    expect(nuxt.api.del).toHaveBeenCalledWith("/user/u2");
    expect(w.findAll(".user-row")).toHaveLength(0);
  });

  it("jezelf kun je niet verwijderen", async () => {
    nuxt.api.get.mockResolvedValue([{ ...anna, id: "admin", role: "admin" }]);
    const w = await mountPagina(Gebruikers);
    expect(w.find("button[aria-label='Verwijderen']").attributes("disabled")).toBeDefined();
    expect(w.text()).toContain("Jezelf kun je niet verwijderen");
  });
});

describe("gebruikers: nieuw", () => {
  it("maakt een gebruiker aan met de gekozen rol", async () => {
    nuxt.api.post.mockResolvedValue({});
    const w = await mountPagina(NieuweGebruiker);
    await invullen(w, { Gebruikersnaam: "bert", Naam: "Bert", "E-mail": "bert@mail.example" });
    await w.find("select").setValue("Kassa");
    await w.find("form").trigger("submit");
    await flushPromises();

    expect(nuxt.api.post).toHaveBeenCalledWith("/user/", {
      username: "bert",
      name: "Bert",
      email: "bert@mail.example",
      role: "kassa",
    });
    expect(nuxt.router.push).toHaveBeenCalledWith({ name: "beheer-gebruiker" });
  });

  it("heeft geen wachtwoordveld: het wachtwoord wordt gegenereerd", async () => {
    const w = await mountPagina(NieuweGebruiker);
    expect(w.find("input[type='password']").exists()).toBe(false);
  });

  it("toont de melding van de API, bv. bij een bestaande gebruikersnaam", async () => {
    nuxt.api.post.mockRejectedValue(fetchError("Gebruiker anna al geregistreerd"));
    const w = await mountPagina(NieuweGebruiker);
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(w.text()).toContain("Gebruiker anna al geregistreerd");
  });
});

describe("gebruikers: wijzigen", () => {
  it("slaat de wijzigingen op", async () => {
    nuxt.api.get.mockResolvedValue(anna);
    nuxt.api.put.mockResolvedValue({});
    const w = await mountPagina(Gebruiker);
    await invullen(w, { Naam: "Anna de Vries" });
    await w.find("form").trigger("submit");
    await flushPromises();

    expect(nuxt.api.put).toHaveBeenCalledWith("/user/u2", expect.objectContaining({ name: "Anna de Vries" }));
    expect(nuxt.router.push).toHaveBeenCalledWith({ name: "beheer-gebruiker" });
  });

  it("het formulier heeft geen wachtwoordveld", async () => {
    nuxt.api.get.mockResolvedValue(anna);
    const w = await mountPagina(Gebruiker);
    expect(w.find("input[type='password']").exists()).toBe(false);
  });

  it("je eigen rol kun je niet wijzigen", async () => {
    nuxt.api.get.mockResolvedValue({ ...anna, id: "admin", role: "admin" });
    const w = await mountPagina(Gebruiker);
    expect(w.find("select").attributes("disabled")).toBeDefined();
  });

  it("het formulier heeft geen wachtwoordveld, ook niet voor jezelf", async () => {
    nuxt.api.get.mockResolvedValue({ ...anna, id: "admin", role: "admin" });
    const w = await mountPagina(Gebruiker);
    expect(w.find("input[type='password']").exists()).toBe(false);
  });

  it("toont de melding van de API als de gebruiker niet te laden is", async () => {
    nuxt.api.get.mockRejectedValue(fetchError("niet gevonden"));
    const w = await mountPagina(Gebruiker);
    expect(w.text()).toContain("niet gevonden");
  });
});

describe("mail aan bezoekers", () => {
  const notenkraker = { id: 1, title: "De Notenkraker", poster: "https://img.example/notenkraker.jpg" };
  const uitvoeringen = [
    { id: 11, aanvang: "2030-02-01T19:00:00Z", gereserveerd: 12, voorstelling: notenkraker },
    { id: 12, aanvang: "2030-02-02T19:00:00Z", gereserveerd: 3, voorstelling: notenkraker },
    { id: 21, aanvang: "2030-03-01T19:00:00Z", gereserveerd: 5, voorstelling: { id: 2, title: "Lear Niet" } },
  ];
  const fields = [
    { key: "naam", label: "Naam", group: "Bezoeker" },
    { key: "link_wijzigen", label: "Bestelling wijzigen", group: "Links" },
    { key: "voorstelling", label: "Voorstelling", group: "Voorstelling" },
    { key: "afbeelding", label: "Afbeelding", group: "Voorstelling", kind: "image" },
  ];

  /** de API: de uitvoeringen en de velden die in een mail kunnen */
  beforeEach(() => {
    nuxt.api.get.mockImplementation(async (url: string) => (url === "/mail/fields" ? fields : uitvoeringen));
  });

  /** de editor van de inhoud (TipTap) */
  const editorOf = (w: VueWrapper) => w.findComponent({ name: "EditorContent" }).props("editor");

  it("verstuurt een testmail en toont het resultaat", async () => {
    nuxt.api.post.mockResolvedValue("<p>Hallo Beheerder</p>");
    const w = await mountPagina(Mail);

    await w.find(".mail-uitvoering input").setValue(true); // de uitvoering kiezen
    await invullen(w, { Onderwerp: "Aanvang later" });
    await w.find("form").trigger("submit");
    await flushPromises();

    expect(nuxt.api.post).toHaveBeenCalledWith(
      "/mail",
      expect.objectContaining({ uitvoeringIds: [11], test: true, previewOnly: false }),
      // het antwoord is de mail zelf, een HTML-pagina
      { html: true },
    );
    // het voorbeeld staat in een iframe, met de eigen opmaak van de mail
    expect(w.find("iframe").attributes("srcdoc")).toContain("Hallo Beheerder");
  });

  it("de inhoud gaat als html naar de API, met de velden als blokjes", async () => {
    nuxt.api.post.mockResolvedValue("<p>Hallo Beheerder</p>");
    const w = await mountPagina(Mail);
    await w.find(".mail-uitvoering input").setValue(true);
    await invullen(w, { Onderwerp: "Aanvang later" });
    await w.find("form").trigger("submit");
    await flushPromises();

    const { content } = nuxt.api.post.mock.calls[0]![1];
    expect(content).toContain('Hallo <span data-field="naam">Naam</span>,<br><br>Wil je');
  });

  it("de standaardtekst begint met de afbeelding, rechts naast de tekst", async () => {
    const w = await mountPagina(Mail);
    await w.find(".mail-uitvoering input").setValue(true);
    await flushPromises();
    expect(w.find(".tiptap .rich-text-field__image").attributes("src")).toBe(notenkraker.poster);
    expect(w.find(".tiptap .rich-text-field__image").classes()).toContain("rich-text-field__image--right");
  });

  /** het vinkje met dit label */
  const checkbox = (w: VueWrapper, label: string) => w.findAll(".v-checkbox").find((box) => box.text() === label);

  it("zonder 'Ook naar mij mailen' vraagt hij alleen een voorbeeld, met een knop die dat zegt", async () => {
    nuxt.api.post.mockResolvedValue("<p>Hallo Beheerder</p>");
    const w = await mountPagina(Mail);
    await w.find(".mail-uitvoering input").setValue(true);
    await invullen(w, { Onderwerp: "Aanvang later" });
    await checkbox(w, "Ook naar mij mailen")!.find("input").setValue(false);
    expect(w.find("button[type=submit]").text()).toBe("Voorbeeld tonen");

    await w.find("form").trigger("submit");
    await flushPromises();
    expect(nuxt.api.post).toHaveBeenCalledWith("/mail", expect.objectContaining({ test: true, previewOnly: true }), {
      html: true,
    });
    expect(w.find("iframe").attributes("srcdoc")).toContain("Hallo Beheerder");
  });

  it("'Ook naar mij mailen' is er alleen bij een test", async () => {
    const w = await mountPagina(Mail);
    expect(checkbox(w, "Ook naar mij mailen")).toBeDefined();
    await checkbox(w, "Test verzending")!.find("input").setValue(false);
    expect(checkbox(w, "Ook naar mij mailen")).toBeUndefined();
  });

  it("Veld invoegen biedt de velden van de API aan: Bezoeker en Links open, de rest ingeklapt", async () => {
    const w = await mountPagina(Mail);
    const menu = w.findAll(".menu .rich-text__group, .menu button").map((item) => item.text());
    expect(menu).toEqual(["Bezoeker", "Naam", "Links", "Bestelling wijzigen", "Voorstelling"]);
  });

  describe("de afbeelding hoort bij de voorstelling van de gekozen uitvoeringen", () => {
    /** kies de uitvoeringen met deze id's (de volgorde van de lijst hierboven) */
    async function kies(w: VueWrapper, ...ids: number[]) {
      const inputs = w.findAll(".mail-uitvoering input");
      for (const id of ids) await inputs[uitvoeringen.findIndex((uitvoering) => uitvoering.id === id)]!.setValue(true);
    }
    /** klap de groep Voorstelling uit (als hij nog dicht is) en kies Afbeelding */
    async function voegAfbeeldingIn(w: VueWrapper) {
      const button = (label: string) => w.findAll(".menu button").find((item) => item.text() === label);
      if (!button("Afbeelding")) await button("Voorstelling")!.trigger("click");
      await button("Afbeelding")!.trigger("click");
    }

    it("zonder gekozen uitvoering zegt invoegen dat je er eerst een moet kiezen", async () => {
      const w = await mountPagina(Mail);
      await voegAfbeeldingIn(w);
      expect(w.find("[role=alert]").text()).toContain("Kies eerst een uitvoering");
    });

    it("bij uitvoeringen van twee voorstellingen zegt invoegen dat het niet duidelijk is welke", async () => {
      const w = await mountPagina(Mail);
      await kies(w, 11, 21);
      await voegAfbeeldingIn(w);
      expect(w.find("[role=alert]").text()).toContain("verschillende voorstellingen");
    });

    it("bij een voorstelling zonder afbeelding zegt invoegen dat", async () => {
      const w = await mountPagina(Mail);
      await kies(w, 21);
      await voegAfbeeldingIn(w);
      expect(w.find("[role=alert]").text()).toContain("Lear Niet heeft geen afbeelding");
    });

    it("bij uitvoeringen van één voorstelling staat de afbeelding in de editor", async () => {
      const w = await mountPagina(Mail);
      await kies(w, 11, 12);
      editorOf(w).commands.focus("end");
      await voegAfbeeldingIn(w);
      await flushPromises();
      expect(w.find(".tiptap .rich-text-field__image").attributes("src")).toBe(notenkraker.poster);
    });

    it("staat de afbeelding er al, en is de voorstelling niet duidelijk: melding bij Versturen, niets verstuurd", async () => {
      localStorage.setItem("customMailHtml", '<p><span data-field="afbeelding">Afbeelding</span>Hallo</p>');
      const w = await mountPagina(Mail);
      await invullen(w, { Onderwerp: "Aanvang later" });
      await kies(w, 11, 21);
      await w.find("form").trigger("submit");
      await flushPromises();
      expect(w.text()).toContain("verschillende voorstellingen");
      expect(nuxt.api.post).not.toHaveBeenCalled();
    });
  });

  it("een lege inhoud zegt na klikken dat hij verplicht is, en verstuurt niets", async () => {
    const w = await mountPagina(Mail);
    await invullen(w, { Onderwerp: "Aanvang later" });
    editorOf(w).commands.clearContent(true);
    await flushPromises();

    await w.find("form").trigger("submit");
    await flushPromises();
    expect(w.text()).toContain("Dit veld is verplicht");
    expect(nuxt.api.post).not.toHaveBeenCalled();
  });

  it("zonder uitvoering zegt hij na klikken wat er mist, ook bij een test, en verstuurt niets", async () => {
    const w = await mountPagina(Mail);
    await invullen(w, { Onderwerp: "Aanvang later" });
    expect(w.text()).not.toContain("Kies minstens één uitvoering");

    await w.find("form").trigger("submit");
    await flushPromises();
    expect(w.text()).toContain("Kies minstens één uitvoering");
    expect(nuxt.api.post).not.toHaveBeenCalled();
  });

  it("toont de melding van de API bij een fout", async () => {
    nuxt.api.post.mockRejectedValue(fetchError("Onbekend veld 'geheim' in de inhoud"));
    const w = await mountPagina(Mail);
    await w.find(".mail-uitvoering input").setValue(true);
    await invullen(w, { Onderwerp: "Aanvang later" });
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(w.text()).toContain("Onbekend veld 'geheim' in de inhoud");
  });
});
