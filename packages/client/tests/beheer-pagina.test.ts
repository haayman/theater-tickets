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
  const uitvoeringen = [{ id: 11, aanvang: "2030-02-01T19:00:00Z", gereserveerd: 12, voorstelling: { title: "De Notenkraker" } }];

  it("verstuurt een testmail en toont het resultaat", async () => {
    nuxt.api.get.mockResolvedValue(uitvoeringen);
    nuxt.api.post.mockResolvedValue("<p>Hallo Beheerder</p>");
    const w = await mountPagina(Mail);

    await w.find(".v-checkbox input").setValue(true); // de uitvoering kiezen
    await invullen(w, { Onderwerp: "Aanvang later" });
    await w.find("form").trigger("submit");
    await flushPromises();

    expect(nuxt.api.post).toHaveBeenCalledWith("/mail", expect.objectContaining({ uitvoeringIds: [11], test: true }));
    expect(w.text()).toContain("Hallo Beheerder");
  });

  it("toont de melding van de API bij een fout", async () => {
    nuxt.api.get.mockResolvedValue(uitvoeringen);
    nuxt.api.post.mockRejectedValue(fetchError("subject: is verplicht"));
    const w = await mountPagina(Mail);
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(w.text()).toContain("subject: is verplicht");
  });
});
