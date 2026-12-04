/**
 * Onverwachte fouten (500): de details (met stacktrace) alleen tijdens
 * ontwikkelen, nooit in productie. Nep: de Express-response en de
 * ArgumentsHost van NestJS (alleen wat het filter gebruikt).
 */
import type { ArgumentsHost } from "@nestjs/common";
import { LegacyExceptionsFilter } from "../../src/common/exceptions.filter.js";

/** vangt het filter een fout; geeft status en body van het antwoord */
function catchError(error: Error) {
  const response = { status: 0, body: "" };
  const res = {
    status(code: number) {
      response.status = code;
      return res;
    },
    send(body: string) {
      response.body = body;
      return res;
    },
  };
  const host = { switchToHttp: () => ({ getResponse: () => res }) } as unknown as ArgumentsHost;
  new LegacyExceptionsFilter().catch(error, host);
  return response;
}

const originalEnv = process.env.NODE_ENV;
afterEach(() => {
  process.env.NODE_ENV = originalEnv;
});

describe("onverwachte fouten", () => {
  it("in productie: een korte melding, zonder details", () => {
    process.env.NODE_ENV = "production";
    const { status, body } = catchError(new Error("geheim detail"));
    expect(status).toBe(500);
    expect(body).not.toContain("geheim detail");
    expect(body).not.toContain("stack");
  });

  it("tijdens ontwikkelen: de details, voor het debuggen", () => {
    process.env.NODE_ENV = "development";
    const { body } = catchError(new Error("geheim detail"));
    expect(body).toContain("geheim detail");
  });
});
