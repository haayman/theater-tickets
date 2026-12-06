// @vitest-environment jsdom
/**
 * Inloggen (pages/login.vue) en een nieuw wachtwoord instellen via de link uit
 * de mail (pages/forgotten/[id]/[token].vue).
 *
 * Echt: de pagina's, useAuth (op localStorage) en de modellen. Nep: Vuetify
 * (stubs; een tekstveld is een <input>), de globale $fetch van useAuth, useAPI
 * en de router.
 */
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import type { Mock } from "vitest";
import { nuxtGlobals } from "./helpers/vue";
import { mountOptions } from "./helpers/mount";
import Login from "~/pages/login.vue";
import Forgotten from "~/pages/forgotten/[id]/[token].vue";

let nuxt: ReturnType<typeof nuxtGlobals>;
let wrapper: VueWrapper | undefined;

beforeEach(() => {
  localStorage.clear();
  nuxt = nuxtGlobals({ route: { params: { id: "u1", token: "abc123" }, query: {} } });
});

afterEach(() => wrapper?.unmount());

/** zo gooit ofetch een fout: technische message, het antwoord van de API in data */
const fetchError = (status: number, data: unknown) =>
  Object.assign(new Error(`[POST] "/api/...": ${status}`), { data, status, response: { status, statusText: "Not Found" } });

const knop = (w: VueWrapper, tekst: string) => w.findAll("button").find((b) => b.text() === tekst)!;

describe("inloggen", () => {
  async function inloggen(gebruikersnaam: string, wachtwoord: string) {
    wrapper = mount(Login, { global: mountOptions() });
    const [naam, ww] = wrapper.findAll("input");
    await naam!.setValue(gebruikersnaam);
    await ww!.setValue(wachtwoord);
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    return wrapper;
  }

  it("gaat na inloggen naar de startpagina", async () => {
    (globalThis.$fetch as unknown as Mock).mockResolvedValueOnce({ token: "jwt", user: { id: "u1", role: "admin" } });
    await inloggen("beheer", "geheim");
    expect(nuxt.router.push).toHaveBeenCalledWith("/");
  });

  it("toont de melding van de API bij een verkeerd wachtwoord", async () => {
    (globalThis.$fetch as unknown as Mock).mockRejectedValueOnce(
      fetchError(401, { message: "Onbekende gebruiker of wachtwoord" }),
    );
    const w = await inloggen("beheer", "fout");
    expect(w.text()).toContain("Onbekende gebruiker of wachtwoord");
    expect(nuxt.router.push).not.toHaveBeenCalled();
  });

  describe("wachtwoord vergeten", () => {
    async function linkAanvragen() {
      wrapper = mount(Login, { global: mountOptions() });
      await knop(wrapper, "Wachtwoord vergeten").trigger("click");
      const velden = wrapper.findAll("input");
      await velden[velden.length - 1]!.setValue("beheer");
      await wrapper.findAll("form")[1]!.trigger("submit");
      await flushPromises();
      return wrapper;
    }

    it("vraagt een link aan voor de gebruikersnaam", async () => {
      nuxt.api.post.mockResolvedValue("mail verstuurd");
      const w = await linkAanvragen();
      expect(nuxt.api.post).toHaveBeenCalledWith("/user/forgotten", { username: "beheer" });
      expect(w.text()).toContain("Controleer je e-mail");
    });

    it("toont de melding van de API bij een onbekende gebruiker", async () => {
      nuxt.api.post.mockRejectedValue(fetchError(404, "niet gevonden"));
      const w = await linkAanvragen();
      expect(w.text()).toContain("niet gevonden");
      expect(w.text()).not.toContain("Not Found");
    });
  });
});

describe("nieuw wachtwoord instellen", () => {
  const gebruiker = { id: "u1", username: "beheer", name: "Beheerder", email: "beheer@mail.example", role: "admin" };

  async function openLink() {
    wrapper = mount(Forgotten, { global: mountOptions() });
    await flushPromises();
    return wrapper;
  }

  it("haalt de gebruiker op met het token uit de link", async () => {
    nuxt.api.get.mockResolvedValue(gebruiker);
    const w = await openLink();
    expect(nuxt.api.get).toHaveBeenCalledWith("/user/u1?token=abc123");
    expect(w.findAll("input").map((i) => (i.element as HTMLInputElement).value)).toContain("Beheerder");
  });

  it("toont de melding van de API bij een ongeldige link", async () => {
    nuxt.api.get.mockRejectedValue(fetchError(403, "Deze link is verlopen of ongeldig"));
    const w = await openLink();
    expect(w.text()).toContain("Deze link is verlopen of ongeldig");
  });

  it("slaat een sterk wachtwoord op", async () => {
    nuxt.api.get.mockResolvedValue(gebruiker);
    // sterktecontrole van de API: score 4 (sterk genoeg; minimaal 3)
    nuxt.api.post.mockResolvedValue({ score: 4, feedback: { warning: "", suggestions: [] } });
    nuxt.api.put.mockResolvedValue({});
    const w = await openLink();

    const wachtwoord = w.findAll("input").at(-1)!;
    // bij elke run een ander, zodat er geen wachtwoord in de code staat
    const nieuw = crypto.randomUUID();
    await wachtwoord.setValue(nieuw);
    await flushPromises();
    await w.find("form").trigger("submit");
    await flushPromises();

    expect(nuxt.api.put).toHaveBeenCalledWith(
      "/user/u1?token=abc123",
      expect.objectContaining({ password: nieuw }),
    );
  });

  it("laat een zwak wachtwoord niet opslaan", async () => {
    nuxt.api.get.mockResolvedValue(gebruiker);
    nuxt.api.post.mockResolvedValue({ score: 1, feedback: { warning: "Te kort", suggestions: ["Gebruik meer woorden"] } });
    const w = await openLink();

    await w.findAll("input").at(-1)!.setValue("kort");
    await flushPromises();

    expect(w.find("button[type=submit]").attributes("disabled")).toBeDefined();
  });
});
