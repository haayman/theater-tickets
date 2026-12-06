import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerModule } from "@nestjs/throttler";
import { DEFAULT_LIMIT } from "./rate-limit.js";
import { RateLimitGuard } from "./rate-limit.guard.js";

/**
 * Rate limiting voor alle routes (zie rate-limit.ts). De tellers staan in het
 * geheugen van de API: er draait er één per organisatie.
 */
@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [{ name: "default", ...DEFAULT_LIMIT }],
      errorMessage: "Te veel verzoeken. Probeer het over een tijdje opnieuw.",
    }),
  ],
  providers: [RateLimitGuard, { provide: APP_GUARD, useExisting: RateLimitGuard }],
})
export class RateLimitModule {}
