import config from "config";
import { getRoot, redirectUrl, setTunnelUrl, webhookUrl } from "../../src/helpers/urls.js";

afterEach(() => setTunnelUrl(undefined));

describe("urls", () => {
  it("zonder tunnel: server.url en server.bank uit de config", () => {
    expect(redirectUrl("r1")).toBe(`${config.get("server.url")}/reserveren/r1/done`);
    expect(webhookUrl("r1")).toBe(`${config.get("server.bank")}/api/payment/bank/r1`);
  });

  it("met tunnel: redirect, links en webhook via het tunneladres", () => {
    setTunnelUrl("https://dev-tickets.loca.lt");
    expect(getRoot()).toBe("https://dev-tickets.loca.lt");
    expect(redirectUrl("r1")).toBe("https://dev-tickets.loca.lt/reserveren/r1/done");
    expect(webhookUrl("r1")).toBe("https://dev-tickets.loca.lt/api/payment/bank/r1");
  });
});
