import config from "config";
import { getRoot, redirectUrl, setTunnelUrl, webhookUrl } from "../../src/helpers/urls.js";

afterEach(() => setTunnelUrl(undefined));

describe("urls", () => {
  it("zonder tunnel: de redirect na betalen op server.url", () => {
    expect(redirectUrl("r1")).toBe(`${config.get("server.url")}/reserveren/r1/done`);
  });

  // Mollie weigert een betaling met een webhook die het niet kan bereiken; zonder
  // webhook werkt betalen ook, via de terugkeer naar 'done' (reservering/betaling.test.ts)
  it("zonder tunnel, met server.bank op localhost (de testconfig): geen webhook", () => {
    expect(config.get<string>("server.bank")).toMatch(/^http:\/\/localhost[:/]/);
    expect(webhookUrl("r1")).toBeUndefined();
  });

  it.each([
    { root: "http://localhost:3000", bereikbaar: false },
    { root: "http://127.0.0.1:3000", bereikbaar: false },
    { root: "https://kaarten.jatheater.nl", bereikbaar: true },
  ])("alleen een webhook als Mollie het adres kan bereiken ($root: $bereikbaar)", ({ root, bereikbaar }) => {
    setTunnelUrl(root); // de tunnel gaat voor server.bank: zo is de basis vrij te kiezen
    expect(webhookUrl("r1") !== undefined).toBe(bereikbaar);
  });

  it("met tunnel: alleen de webhook loopt via het tunneladres", () => {
    setTunnelUrl("https://dev-tickets.loca.lt");
    expect(webhookUrl("r1")).toBe("https://dev-tickets.loca.lt/api/payment/bank/r1");
  });

  // de browser hoort niet via de tunnel te gaan: loca.lt vraagt browsers om een
  // wachtwoord (het IP-adres) en geeft regelmatig een bad gateway
  it("met tunnel: de redirect na betalen en de links blijven op server.url", () => {
    setTunnelUrl("https://dev-tickets.loca.lt");
    expect(getRoot()).toBe(config.get("server.url"));
    expect(redirectUrl("r1")).toBe(`${config.get("server.url")}/reserveren/r1/done`);
  });
});
