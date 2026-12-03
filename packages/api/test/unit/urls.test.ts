import config from "config";
import { getRoot, redirectUrl, setTunnelUrl, webhookUrl } from "../../src/helpers/urls.js";

afterEach(() => setTunnelUrl(undefined));

describe("urls", () => {
  it("zonder tunnel: server.url en server.bank uit de config", () => {
    expect(redirectUrl("r1")).toBe(`${config.get("server.url")}/reserveren/r1/done`);
    expect(webhookUrl("r1")).toBe(`${config.get("server.bank")}/api/payment/bank/r1`);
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
