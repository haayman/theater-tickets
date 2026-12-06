import { Module } from "@nestjs/common";
import { DatabaseModule } from "./database/database.module.js";
import { MollieModule } from "./mollie/mollie.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { UsersModule } from "./users/users.module.js";
import { QueuesModule } from "./queues/queues.module.js";
import { VoorstellingModule } from "./voorstelling/voorstelling.module.js";
import { UitvoeringModule } from "./uitvoering/uitvoering.module.js";
import { MailModule } from "./mail/mail.module.js";
import { ReserveringModule } from "./reservering/reservering.module.js";
import { LogModule } from "./log/log.module.js";
import { ChangesModule } from "./changes/changes.module.js";
import { RateLimitModule } from "./rate-limit/rate-limit.module.js";

@Module({
  imports: [
    DatabaseModule,
    MollieModule,
    QueuesModule,
    AuthModule,
    UsersModule,
    VoorstellingModule,
    UitvoeringModule,
    MailModule,
    ReserveringModule,
    LogModule,
    ChangesModule,
    RateLimitModule,
  ],
})
export class AppModule {}
