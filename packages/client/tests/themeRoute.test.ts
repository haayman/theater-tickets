/**
 * De route /theme/** van de site (server/routes/theme): theme.json en de bestanden
 * uit public/ van het thema in THEME_DIR. Echt: h3 (de server onder Nuxt) en een
 * thema in een tijdelijke map; de route krijgt de h3-functies als globals, zoals
 * Nitro ze automatisch importeert.
 */
import { mkdirSync, mkdtempSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as h3 from "h3";

let themeDir: string;

/** de h3-functies die de route zonder import gebruikt (vitest haalt globals voor elke test weg) */
function stubH3() {
  for (const name of ["defineEventHandler", "getRouterParam", "getRequestHeader", "createError", "setResponseHeaders", "setResponseStatus", "sendStream"] as const) {
    vi.stubGlobal(name, h3[name]);
  }
}
beforeEach(stubH3);
let server: Server;
let baseUrl: string;

beforeAll(async () => {
  themeDir = mkdtempSync(join(tmpdir(), "thema-"));
  mkdirSync(join(themeDir, "public"));
  mkdirSync(join(themeDir, "emails"));
  writeFileSync(join(themeDir, "theme.json"), JSON.stringify({ name: "Testtheater", colors: {} }));
  writeFileSync(join(themeDir, "public", "site.css"), "h1 { color: red; }");
  writeFileSync(join(themeDir, "public", "logo.png"), "png");
  writeFileSync(join(themeDir, "emails", "ticket.ejs"), "niet voor de browser");
  process.env.THEME_DIR = themeDir;

  stubH3();
  const { default: handler } = await import("../server/routes/theme/[...path]");
  const app = h3.createApp().use(h3.createRouter().get("/theme/**:path", handler));
  server = createServer(h3.toNodeListener(app));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.close();
  rmSync(themeDir, { recursive: true });
  delete process.env.THEME_DIR;
});

const get = (path: string) => fetch(baseUrl + path);

describe("themabestanden van de site", () => {
  it("geeft theme.json uit de map van het thema", async () => {
    const response = await get("/theme/theme.json");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ name: "Testtheater", colors: {} });
  });

  it.each([
    { path: "/theme/site.css", contentType: "text/css" },
    { path: "/theme/logo.png", contentType: "image/png" },
  ])("geeft $path uit public/ als $contentType", async ({ path, contentType }) => {
    const response = await get(path);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain(contentType);
  });

  // geen verouderd thema uit de cache van de browser, bv. na het wisselen van thema
  it("de browser moet elke keer vragen of het bestand nog klopt", async () => {
    const response = await get("/theme/theme.json");
    expect(response.headers.get("cache-control")).toBe("no-cache");
  });

  it("een ongewijzigd bestand geeft 304 zonder inhoud", async () => {
    const etag = (await get("/theme/site.css")).headers.get("etag")!;
    const response = await fetch(baseUrl + "/theme/site.css", { headers: { "if-none-match": etag } });
    expect(response.status).toBe(304);
  });

  it("een gewijzigd bestand komt opnieuw mee", async () => {
    const response = await fetch(baseUrl + "/theme/site.css", { headers: { "if-none-match": '"een-oudere-versie"' } });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("h1 { color: red; }");
  });

  // bv. eerst pnpm dev:jatheater, daarna dev:semprecrescendo; na een checkout
  // hebben de bestanden van alle thema's dezelfde wijzigingstijd
  it("na het wisselen van thema komt het nieuwe thema mee, ook met dezelfde wijzigingstijd", async () => {
    const eerste = await get("/theme/theme.json");
    // wat de browser bij de volgende keer meestuurt om te vragen of zijn kopie nog klopt
    const validators = { "if-none-match": eerste.headers.get("etag")! };

    const anderThema = mkdtempSync(join(tmpdir(), "thema-"));
    const anderBestand = join(anderThema, "theme.json");
    writeFileSync(anderBestand, JSON.stringify({ name: "Ander theater", colors: {} }));
    const { mtime } = statSync(join(themeDir, "theme.json"));
    utimesSync(anderBestand, mtime, mtime);
    process.env.THEME_DIR = anderThema;
    try {
      const response = await fetch(baseUrl + "/theme/theme.json", { headers: validators });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ name: "Ander theater", colors: {} });
    } finally {
      process.env.THEME_DIR = themeDir;
      rmSync(anderThema, { recursive: true });
    }
  });

  it("een bestand dat niet bestaat geeft 404", async () => {
    expect((await get("/theme/bestaat-niet.png")).status).toBe(404);
  });

  // alleen theme.json en public/: mailtemplates en wat er verder in de map staat niet
  it.each(["/theme/emails/ticket.ejs", "/theme/..%2Femails%2Fticket.ejs", "/theme/..%2Ftheme.json", "/theme/..%2F..%2F..%2Fetc%2Fpasswd"])(
    "%s is niet bereikbaar",
    async (path) => {
      expect((await get(path)).status).toBe(404);
    },
  );
});
