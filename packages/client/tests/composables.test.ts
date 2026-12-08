// @vitest-environment jsdom
/**
 * useAPI (verzoeken naar de API), useAuth (inloggen en rechten) en
 * useServerChanges (wijzigingen van de server via Server-Sent Events).
 *
 * Echt: useAuth met @vueuse/core useStorage op de localStorage van jsdom.
 * Nep: de netwerkfuncties. useAPI gebruikt $fetch uit ofetch (vi.mock), useAuth
 * de globale $fetch van Nuxt (nuxtGlobals). EventSource is een nep-versie die
 * doet wat de server doet (helpers/eventSource). Er gaan geen echte verzoeken uit.
 */
import { effectScope, nextTick, ref } from "vue";
import type { Mock } from "vitest";
import { $fetch as ofetch } from "ofetch";
import { nuxtGlobals } from "./helpers/vue";
import { useAPI } from "~/composables/useApi";
import { ApiUnreachableError } from "~/utils/apiError";
import { useAuth } from "~/composables/useAuth";
import { useServerChanges, type ServerChange, type ServerChangesOptions } from "~/composables/useServerChanges";

vi.mock("ofetch", () => ({ $fetch: vi.fn() }));

const admin = { id: "u1", username: "beheer", name: "Beheerder", role: "admin" };

let nuxt: ReturnType<typeof nuxtGlobals>;

beforeEach(() => {
  localStorage.clear();
  nuxt = nuxtGlobals();
  vi.stubGlobal("useAuth", useAuth);
});

/** de globale $fetch van Nuxt (een vi.fn() uit nuxtGlobals) */
const nuxtFetch = () => globalThis.$fetch as unknown as Mock;

/** route-middleware aanroepen; deze middleware kijkt niet naar de routes */
const doorloop = (middleware: (to: never, from: never) => unknown) => middleware({} as never, {} as never);

/** inloggen met een geslaagd antwoord van POST /auth */
async function inloggenAls(user: Record<string, unknown>) {
  nuxtFetch().mockResolvedValueOnce({ token: "jwt-token", user });
  await useAuth().login({ username: "beheer", password: crypto.randomUUID() });
}

const unauthorized = () => Object.assign(new Error("Unauthorized"), { status: 401 });

/** de verzoeken die useAuth zelf deed (inloggen, verversen, uitloggen), als "METHODE pad" */
const authVerzoeken = () =>
  nuxtFetch().mock.calls.map(([pad, opties]) => `${(opties as { method?: string } | undefined)?.method ?? "GET"} ${pad}`);

describe("useAuth", () => {
  it("bewaart na inloggen het token en de gebruiker", async () => {
    await inloggenAls(admin);
    const auth = useAuth();
    expect(auth.user.value?.name).toBe("Beheerder");
    expect(auth.getAuthorizationHeader()).toEqual({ authorization: "Bearer jwt-token" });
  });

  // een script op de pagina (XSS) kan het dan niet uit localStorage halen
  it("bewaart het token alleen in het geheugen, niet in localStorage", async () => {
    await inloggenAls(admin);
    await nextTick();
    expect(JSON.stringify({ ...localStorage })).not.toContain("jwt-token");
  });

  it("geeft bij een mislukte login de melding van de API door", async () => {
    nuxtFetch().mockRejectedValueOnce({
      data: { message: "Onbekende gebruiker of wachtwoord" },
    });
    await expect(useAuth().login({ username: "beheer", password: crypto.randomUUID() })).rejects.toThrow(
      "Onbekende gebruiker of wachtwoord",
    );
  });

  it("is na uitloggen niemand meer en stuurt geen token mee", async () => {
    await inloggenAls(admin);
    nuxtFetch().mockResolvedValueOnce({});
    useAuth().logout();
    await nextTick(); // useStorage schrijft naar localStorage na de huidige tick
    expect(useAuth().user.value).toBeNull();
    expect(useAuth().getAuthorizationHeader()).toBeUndefined();
  });

  it("beëindigt bij uitloggen ook de sessie bij de API", async () => {
    await inloggenAls(admin);
    nuxtFetch().mockResolvedValueOnce({});
    useAuth().logout();
    expect(authVerzoeken()).toContain("POST /api/auth/logout");
  });

  it("logt ook uit als de API bij uitloggen niet bereikbaar is", async () => {
    await inloggenAls(admin);
    nuxtFetch().mockRejectedValueOnce(new Error("Failed to fetch"));
    useAuth().logout();
    await nextTick();
    expect(useAuth().user.value).toBeNull();
  });

  // een ander tabblad heeft uitgelogd: localStorage "user" is leeg, het token hier nog niet
  it("stuurt geen token mee als de gebruiker (in een ander tabblad) is uitgelogd", async () => {
    await inloggenAls(admin);
    localStorage.removeItem("user");
    window.dispatchEvent(new StorageEvent("storage", { key: "user", newValue: null }));
    await nextTick();
    expect(useAuth().getAuthorizationHeader()).toBeUndefined();
  });

  it.each([
    { rol: "admin", rechten: { isAdministrator: true, isSpeler: true, isKassa: false } },
    { rol: "speler", rechten: { isAdministrator: false, isSpeler: true, isKassa: false } },
    { rol: "kassa", rechten: { isAdministrator: false, isSpeler: false, isKassa: true } },
  ])("rechten van een $rol", async ({ rol, rechten }) => {
    await inloggenAls({ ...admin, role: rol });
    const { isAdministrator, isSpeler, isKassa } = useAuth();
    expect({ isAdministrator: isAdministrator.value, isSpeler: isSpeler.value, isKassa: isKassa.value }).toEqual(
      rechten,
    );
  });

  it("zonder inlog is niemand gemachtigd", () => {
    expect(useAuth().isAuthorized("speler")).toBe(false);
  });
});

describe("useAPI", () => {
  const fetchMock = ofetch as unknown as Mock;

  it("zet /api voor het pad en stuurt het token mee", async () => {
    await inloggenAls(admin);
    fetchMock.mockResolvedValueOnce([]);
    await useAPI().get("/voorstelling");
    expect(fetchMock).toHaveBeenCalledWith("/api/voorstelling", {
      method: "GET",
      headers: { authorization: "Bearer jwt-token" },
    });
  });

  it("stuurt bij post en put de data als body", async () => {
    fetchMock.mockResolvedValue({});
    await useAPI().post("/reservering", { naam: "Anna" });
    await useAPI().put("/reservering/r1", { naam: "Bert" });
    expect(fetchMock.mock.calls.map(([url, opties]) => [url, opties.method, opties.body])).toEqual([
      ["/api/reservering", "POST", { naam: "Anna" }],
      ["/api/reservering/r1", "PUT", { naam: "Bert" }],
    ]);
  });

  describe("bij een 401 (access-token verlopen)", () => {
    it("ververst het token en doet het verzoek opnieuw, met het nieuwe token", async () => {
      await inloggenAls(admin);
      fetchMock.mockRejectedValueOnce(unauthorized()).mockResolvedValueOnce(["gebruikers"]);
      nuxtFetch().mockResolvedValueOnce({ token: "nieuw-token", user: admin });

      expect(await useAPI().get("/user")).toEqual(["gebruikers"]);
      expect(fetchMock).toHaveBeenLastCalledWith("/api/user", {
        method: "GET",
        headers: { authorization: "Bearer nieuw-token" },
      });
    });

    it("logt uit als de sessie ook verlopen is", async () => {
      await inloggenAls(admin);
      fetchMock.mockRejectedValueOnce(unauthorized());
      nuxtFetch().mockRejectedValueOnce(unauthorized());

      await expect(useAPI().get("/user")).rejects.toThrow("Unauthorized");
      await nextTick();
      expect(useAuth().user.value).toBeNull();
    });

    it("blijft ingelogd als verversen om een andere reden mislukt (API even weg)", async () => {
      await inloggenAls(admin);
      fetchMock.mockRejectedValueOnce(unauthorized());
      nuxtFetch().mockRejectedValueOnce(Object.assign(new Error("Bad Gateway"), { status: 502 }));

      await expect(useAPI().get("/user")).rejects.toThrow("Unauthorized");
      expect(useAuth().user.value).not.toBeNull();
    });

    it("ververst één keer als meerdere verzoeken tegelijk een 401 krijgen", async () => {
      await inloggenAls(admin);
      fetchMock
        .mockRejectedValueOnce(unauthorized())
        .mockRejectedValueOnce(unauthorized())
        .mockResolvedValue("ok");
      nuxtFetch().mockResolvedValueOnce({ token: "nieuw-token", user: admin });

      await Promise.all([useAPI().get("/user"), useAPI().get("/log")]);

      expect(authVerzoeken().filter((verzoek) => verzoek === "POST /api/auth/refresh")).toHaveLength(1);
    });

    it("ververst niet als er niemand is ingelogd", async () => {
      fetchMock.mockRejectedValueOnce(unauthorized());

      await expect(useAPI().get("/user")).rejects.toThrow("Unauthorized");
      expect(authVerzoeken()).toEqual([]);
    });
  });

  // bv. een verkeerde proxy-instelling: /api komt bij de site uit in plaats van bij de API
  it("meldt dat de API niet bereikbaar is als er een HTML-pagina terugkomt", async () => {
    fetchMock.mockResolvedValueOnce("<!DOCTYPE html><html><body>site</body></html>");
    await expect(useAPI().get("/voorstelling")).rejects.toBeInstanceOf(ApiUnreachableError);
  });

  // het voorbeeld van een mail (POST /mail met test) is wél een HTML-pagina van de API
  it("geeft een HTML-pagina door als het verzoek er een verwacht", async () => {
    const mail = "<!DOCTYPE html><html><body>mail</body></html>";
    fetchMock.mockResolvedValueOnce(mail);
    await expect(useAPI().post("/mail", { test: true }, { html: true })).resolves.toBe(mail);
    expect(fetchMock.mock.calls[0]![1]).not.toHaveProperty("html");
  });

  it("blijft ingelogd bij andere fouten", async () => {
    await inloggenAls(admin);
    fetchMock.mockRejectedValueOnce(Object.assign(new Error("Bad Request"), { status: 400 }));
    await expect(useAPI().get("/user")).rejects.toThrow("Bad Request");
    expect(useAuth().user.value).not.toBeNull();
  });
});

describe("na het (her)laden van de site", () => {
  async function startPlugin() {
    const { default: plugin } = await import("~/plugins/auth.client");
    await (plugin as () => Promise<void>)();
  }

  it("haalt een ingelogde gebruiker met de sessie-cookie een nieuw token", async () => {
    localStorage.setItem("user", JSON.stringify(admin));
    nuxtFetch().mockResolvedValueOnce({ token: "nieuw-token", user: { ...admin, name: "Nieuwe naam" } });

    await startPlugin();

    expect(useAuth().getAuthorizationHeader()).toEqual({ authorization: "Bearer nieuw-token" });
    expect(useAuth().user.value?.name).toBe("Nieuwe naam");
  });

  it("is uitgelogd als de sessie verlopen is", async () => {
    localStorage.setItem("user", JSON.stringify(admin));
    nuxtFetch().mockRejectedValueOnce(unauthorized());

    await startPlugin();
    await nextTick();

    expect(useAuth().user.value).toBeNull();
  });

  it("vraagt niets aan de API als er niemand ingelogd was", async () => {
    await startPlugin();
    expect(authVerzoeken()).toEqual([]);
  });

  it("ruimt het token van vóór de sessies op uit localStorage", async () => {
    localStorage.setItem("accessToken", "oud-token");
    await startPlugin();
    expect(localStorage.getItem("accessToken")).toBeNull();
  });
});

describe("middleware", () => {
  it("auth: zonder inlog terug naar de startpagina", async () => {
    const { default: auth } = await import("~/middleware/auth");
    expect(doorloop(auth)).toBe("/");
  });

  it("auth: ingelogd mag verder", async () => {
    await inloggenAls(admin);
    const { default: auth } = await import("~/middleware/auth");
    expect(doorloop(auth)).toBeUndefined();
  });

  it("admin: een speler mag niet in het beheer", async () => {
    await inloggenAls({ ...admin, role: "speler" });
    const { default: adminOnly } = await import("~/middleware/admin");
    expect(doorloop(adminOnly)).toBe("/");
  });

  it("admin: een beheerder mag verder", async () => {
    await inloggenAls(admin);
    const { default: adminOnly } = await import("~/middleware/admin");
    expect(doorloop(adminOnly)).toBeUndefined();
  });
});

describe("uitloggen op een beveiligde pagina", () => {
  // de plugin kijkt zolang de app draait; hier stopt hij na elke test
  let scope: ReturnType<typeof effectScope>;
  afterEach(() => scope.stop());

  /** de plugin draaien met de router op een pagina met deze route-records (ouder → kind) */
  async function startPlugin(matched: { meta: Record<string, unknown> }[]) {
    Object.assign(nuxt.router, { currentRoute: ref({ matched }) });
    const { default: plugin } = await import("~/plugins/logoutRedirect.client");
    scope = effectScope();
    scope.run(() => (plugin as () => void)());
  }

  // zoals /beheer/gebruiker: beheer.vue (auth) met daarin gebruiker.vue (admin)
  const gebruikersPagina = [{ meta: { middleware: "auth" } }, { meta: { middleware: "admin" } }];

  it("stuurt na uitloggen naar de startpagina", async () => {
    await inloggenAls(admin);
    await startPlugin(gebruikersPagina);
    nuxtFetch().mockResolvedValueOnce({});
    useAuth().logout();
    await nextTick();
    expect(nuxt.navigatedTo).toEqual(["/"]);
  });

  it("laat je na uitloggen op een openbare pagina staan", async () => {
    await inloggenAls(admin);
    await startPlugin([{ meta: {} }]);
    nuxtFetch().mockResolvedValueOnce({});
    useAuth().logout();
    await nextTick();
    expect(nuxt.navigatedTo).toEqual([]);
  });
});

describe("useServerChanges", () => {
  /** luister zoals een component dat doet (in een scope, die stop() opruimt); verzamelt wat binnenkomt */
  async function listen(options: Partial<ServerChangesOptions> = {}) {
    const changes: ServerChange[] = [];
    const connects: boolean[] = [];
    const scope = effectScope();
    const stop = scope.run(() =>
      useServerChanges().listen({
        onChange: (change) => changes.push(change),
        onConnect: (reconnected) => connects.push(reconnected),
        ...options,
      }),
    )!;
    await Promise.resolve(); // "connected" komt na een microtask
    return { changes, connects, scope, stop };
  }

  it("opent /api/events en geeft de wijzigingen door", async () => {
    const { changes } = await listen();
    nuxt.serverEvents.send({ type: "uitvoering", id: 12 });
    expect([...nuxt.serverEvents.open].map((source) => source.url)).toEqual(["/api/events"]);
    expect(changes).toEqual([{ type: "uitvoering", id: 12 }]);
  });

  it("krijgt de wijzigingen aan een reservering alleen als hij die volgt", async () => {
    const { changes } = await listen({ reservering: "r1" });
    nuxt.serverEvents.send({ type: "reservering", id: "r1" });
    nuxt.serverEvents.send({ type: "reservering", id: "r2" });
    expect([...nuxt.serverEvents.open].map((source) => source.url)).toEqual(["/api/events?reservering=r1"]);
    expect(changes).toEqual([{ type: "reservering", id: "r1" }]);
  });

  it("meldt na een onderbreking dat er wijzigingen gemist kunnen zijn", async () => {
    const { connects } = await listen();
    nuxt.serverEvents.reconnect();
    expect(connects).toEqual([false, true]); // eerst verbonden, daarna opnieuw verbonden
  });

  it("sluit de verbinding als het component verdwijnt", async () => {
    const { scope } = await listen();
    scope.stop();
    expect(nuxt.serverEvents.open.size).toBe(0);
  });

  it("stop() sluit de verbinding ook eerder", async () => {
    const { stop, changes } = await listen();
    stop();
    nuxt.serverEvents.send({ type: "uitvoering", id: 12 });
    expect(changes).toEqual([]);
  });
});
