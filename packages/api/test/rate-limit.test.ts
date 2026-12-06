import request from "supertest";
import { createTestApp, TestApp } from "./testApp.js";
import getAuthToken from "./getAuthToken.js";
import { DEFAULT_LIMIT } from "../src/rate-limit/rate-limit.js";
import { generatePassword } from "../src/helpers/password.js";

/**
 * Rate limiting (src/rate-limit). Echt: de app met de echte throttler (tellers in
 * het geheugen). Elke test is een andere bezoeker: een eigen IP-adres in
 * X-Forwarded-For, zoals de site (de proxy voor de API) dat doorgeeft. Zo tellen
 * de tests niet bij elkaar op.
 *
 * Een guard draait vóór de validatie: een ongeldig verzoek telt ook mee. Daarom
 * kunnen de meeste tests met lege verzoeken (400) de limiet bereiken.
 */

let app: TestApp;
let volgendIp = 1;

beforeAll(async () => {
  app = await createTestApp({ rateLimit: true });
});

afterAll(async () => {
  await app.close();
});

/** een nieuwe bezoeker: verzoeken vanaf een eigen IP-adres */
function bezoeker(ip = `203.0.113.${volgendIp++}`) {
  const http = request(app.http);
  return {
    ip,
    get: (path: string) => http.get(path).set("X-Forwarded-For", ip),
    post: (path: string, body: object = {}) => http.post(path).set("X-Forwarded-For", ip).send(body),
  };
}

/** een inlogpoging met een verkeerd wachtwoord (een willekeurig, zodat er geen in de code staat) */
const verkeerdWachtwoord = (username: string) => ({ username, password: generatePassword() });

/** doe hetzelfde verzoek `aantal` keer na elkaar; geeft de statussen */
async function herhaal(aantal: number, verzoek: () => request.Test): Promise<number[]> {
  const statussen: number[] = [];
  for (let keer = 0; keer < aantal; keer++) {
    statussen.push((await verzoek()).status);
  }
  return statussen;
}

describe("inloggen", () => {
  const LIMIET = 10; // per kwartier

  it("na tien pogingen krijg je 429, met hoe lang je moet wachten", async () => {
    const anna = bezoeker();
    const statussen = await herhaal(LIMIET, () => anna.post("/api/auth", verkeerdWachtwoord("anna")));
    expect(statussen.every((status) => status === 401)).toBe(true);

    const res = await anna.post("/api/auth", verkeerdWachtwoord("anna"));

    expect(res.status).toBe(429);
    expect(res.headers["retry-after"]).toBeDefined();
  });

  it("een andere bezoeker kan dan gewoon proberen", async () => {
    const anna = bezoeker();
    await herhaal(LIMIET + 1, () => anna.post("/api/auth", verkeerdWachtwoord("anna")));

    const res = await bezoeker().post("/api/auth", verkeerdWachtwoord("bert"));

    expect(res.status).toBe(401);
  });

  it("de rest van de site blijft werken voor wie de limiet bereikt", async () => {
    const anna = bezoeker();
    await herhaal(LIMIET + 1, () => anna.post("/api/auth", verkeerdWachtwoord("anna")));

    expect((await anna.get("/api/voorstelling")).status).toBe(200);
  });

  // de reverse proxy zet het echte adres achteraan; wat de bezoeker zelf in de
  // header zet, staat ervoor en telt niet (anders verzint hij elke keer een ander)
  it("telt het adres dat de proxy toevoegt, niet wat de bezoeker zelf meestuurt", async () => {
    const echtAdres = "198.51.100.7";
    let verzonnen = 1;
    const statussen = await herhaal(LIMIET + 1, () =>
      request(app.http)
        .post("/api/auth")
        .set("X-Forwarded-For", `10.0.0.${verzonnen++}, ${echtAdres}`)
        .send(verkeerdWachtwoord("anna")),
    );

    expect(statussen.at(-1)).toBe(429);
  });
});

describe("mails op verzoek van een bezoeker", () => {
  const LIMIET = 5; // per uur

  it.each([
    { route: "wachtwoord vergeten", verzoek: (wie: ReturnType<typeof bezoeker>) => wie.post("/api/user/forgotten", {}) },
    { route: "kaarten opnieuw sturen", verzoek: (wie: ReturnType<typeof bezoeker>) => wie.get("/api/reservering/bestaat-niet/resend") },
  ])("$route: na vijf keer 429", async ({ verzoek }) => {
    const anna = bezoeker();
    const statussen = await herhaal(LIMIET + 1, () => verzoek(anna));

    expect(statussen.slice(0, LIMIET)).not.toContain(429);
    expect(statussen.at(-1)).toBe(429);
  });
});

describe("reserveren", () => {
  const LIMIET = 20; // per uur, voor een bezoeker

  it("een bezoeker krijgt na twintig keer 429", async () => {
    const anna = bezoeker();
    const statussen = await herhaal(LIMIET + 1, () => anna.post("/api/reservering", {}));

    expect(statussen.slice(0, LIMIET).every((status) => status === 400)).toBe(true);
    expect(statussen.at(-1)).toBe(429);
  });

  it("de kassa (ingelogd) kan de hele avond reserveren", async () => {
    const kassa = getAuthToken("kassa");
    const ip = bezoeker().ip;
    const statussen = await herhaal(LIMIET + 1, () =>
      request(app.http).post("/api/reservering").set("X-Forwarded-For", ip).set("Authorization", kassa).send({}),
    );

    expect(statussen).not.toContain(429);
  });
});

describe("zonder limiet", () => {
  // Mollie stuurt webhooks voor al zijn klanten vanaf dezelfde adressen
  it("de webhook van Mollie", async () => {
    const mollie = bezoeker();
    const statussen = await herhaal(DEFAULT_LIMIT.limit + 1, () => mollie.post("/api/payment/bank/bestaat-niet", {}));

    expect(statussen).not.toContain(429);
  });
});

it(`na ${DEFAULT_LIMIT.limit} verzoeken per minuut naar dezelfde route krijg je 429`, async () => {
  const anna = bezoeker();
  const statussen = await herhaal(DEFAULT_LIMIT.limit + 1, () => anna.get("/api/auth/me"));

  expect(statussen.slice(0, DEFAULT_LIMIT.limit)).not.toContain(429);
  expect(statussen.at(-1)).toBe(429);
});
