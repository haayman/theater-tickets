/**
 * MollieSdkClient tegen nagebootste antwoorden van de Mollie-API (fetch vervangen):
 * controleert welke verzoeken de SDK verstuurt en hoe de antwoorden worden omgezet.
 */
import { MollieSdkClient } from "../src/mollie/mollie-sdk-client.js";

const links = (extra = {}) => ({
  self: { href: "https://api.mollie.com/v2/payments/tr_5B8cwPMGnU", type: "application/hal+json" },
  dashboard: { href: "https://my.mollie.com/dashboard/org_1/payments/tr_5B8cwPMGnU", type: "text/html" },
  documentation: { href: "https://docs.mollie.com/", type: "text/html" },
  ...extra,
});

const paymentJson = (status: string, extra = {}) => ({
  resource: "payment",
  id: "tr_5B8cwPMGnU",
  mode: "test",
  createdAt: "2026-12-01T09:13:37+00:00",
  amount: { currency: "EUR", value: "20.00" },
  description: "2x volwassenen: €20.00",
  method: null,
  metadata: { reservering_id: "r1" },
  status,
  isCancelable: false,
  profileId: "pfl_QkEhN94Ba",
  sequenceType: "oneoff",
  redirectUrl: "https://tickets.example/reserveren/r1/done",
  webhookUrl: "https://tickets.example/api/payment/bank/r1",
  _links: links(),
  ...extra,
});

const requests: { url: string; method: string; headers: Headers; body: any }[] = [];

function antwoord(json: unknown, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: Request | string, init?: RequestInit) => {
      const req = input instanceof Request ? input : new Request(input, init);
      const text = await req.text();
      requests.push({ url: req.url, method: req.method, headers: req.headers, body: text ? JSON.parse(text) : undefined });
      return new Response(JSON.stringify(json), {
        status,
        headers: { "content-type": "application/hal+json" },
      });
    }),
  );
}

const client = new MollieSdkClient("test_dummykeyfortestsonlyxxxxxxxxxxxx");

beforeEach(() => {
  requests.length = 0;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("MollieSdkClient", () => {
  it("maakt een betaling aan", async () => {
    antwoord(
      paymentJson("open", {
        _links: links({ checkout: { href: "https://www.mollie.com/checkout/select-method/7UhSN1zuXS", type: "text/html" } }),
      }),
      201,
    );

    const payment = await client.createPayment({
      amount: 20,
      description: "2x volwassenen: €20.00",
      redirectUrl: "https://tickets.example/reserveren/r1/done",
      webhookUrl: "https://tickets.example/api/payment/bank/r1",
      metadata: { reservering_id: "r1" },
    });

    expect(requests[0].method).toBe("POST");
    expect(requests[0].url).toBe("https://api.mollie.com/v2/payments");
    expect(requests[0].headers.get("authorization")).toBe("Bearer test_dummykeyfortestsonlyxxxxxxxxxxxx");
    expect(requests[0].body).toMatchObject({
      amount: { currency: "EUR", value: "20.00" },
      description: "2x volwassenen: €20.00",
      redirectUrl: "https://tickets.example/reserveren/r1/done",
      webhookUrl: "https://tickets.example/api/payment/bank/r1",
      metadata: { reservering_id: "r1" },
    });
    expect(payment).toEqual({
      id: "tr_5B8cwPMGnU",
      status: "open",
      amount: 20,
      amountRefunded: undefined,
      amountRemaining: undefined,
      paidAt: undefined,
      checkoutUrl: "https://www.mollie.com/checkout/select-method/7UhSN1zuXS",
    });
  });

  it("haalt een betaalde betaling op", async () => {
    antwoord(
      paymentJson("paid", {
        paidAt: "2026-12-01T09:20:00+00:00",
        amountRefunded: { currency: "EUR", value: "0.00" },
        amountRemaining: { currency: "EUR", value: "20.00" },
      }),
    );

    const payment = await client.getPayment("tr_5B8cwPMGnU");

    expect(requests[0].method).toBe("GET");
    expect(requests[0].url).toBe("https://api.mollie.com/v2/payments/tr_5B8cwPMGnU");
    expect(payment).toMatchObject({
      status: "paid",
      amount: 20,
      amountRefunded: 0,
      amountRemaining: 20,
      paidAt: new Date("2026-12-01T09:20:00+00:00"),
      checkoutUrl: undefined,
    });
  });

  it("betaalt terug met een idempotency-key", async () => {
    antwoord(
      {
        resource: "refund",
        id: "re_4qqhO89gsT",
        mode: "test",
        amount: { currency: "EUR", value: "10.00" },
        status: "pending",
        createdAt: "2026-12-01T10:00:00+00:00",
        description: "",
        metadata: null,
        paymentId: "tr_5B8cwPMGnU",
        _links: {
          self: { href: "https://api.mollie.com/v2/payments/tr_5B8cwPMGnU/refunds/re_4qqhO89gsT", type: "application/hal+json" },
          payment: { href: "https://api.mollie.com/v2/payments/tr_5B8cwPMGnU", type: "application/hal+json" },
          documentation: { href: "https://docs.mollie.com/", type: "text/html" },
        },
      },
      201,
    );

    const refund = await client.createRefund({ paymentId: "tr_5B8cwPMGnU", amount: 10, idempotencyKey: "refund:tr_5B8cwPMGnU:1:10.00" });

    expect(requests[0].method).toBe("POST");
    expect(requests[0].url).toBe("https://api.mollie.com/v2/payments/tr_5B8cwPMGnU/refunds");
    expect(requests[0].headers.get("idempotency-key")).toBe("refund:tr_5B8cwPMGnU:1:10.00");
    expect(requests[0].body).toMatchObject({ amount: { currency: "EUR", value: "10.00" } });
    expect(refund).toEqual({ amount: 10 });
  });

  it("gooit bij een onbekende betaling een fout van de SDK", async () => {
    antwoord({ status: 404, title: "Not Found", detail: "No payment exists with token tr_onbekend.", _links: { documentation: { href: "https://docs.mollie.com/", type: "text/html" } } }, 404);
    await expect(client.getPayment("tr_onbekend")).rejects.toThrow(/No payment exists/);
  });
});
