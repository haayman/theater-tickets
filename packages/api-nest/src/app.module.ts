import { Module } from "@nestjs/common";
import { DatabaseModule } from "./database/database.module.js";
import { MollieModule } from "./mollie/mollie.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { UsersModule } from "./users/users.module.js";
import { QueuesModule } from "./queues/queues.module.js";
import { VoorstellingModule } from "./voorstelling/voorstelling.module.js";
import { UitvoeringModule } from "./uitvoering/uitvoering.module.js";
import { MailModule } from "./mail/mail.module.js";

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
  ],
})
export class AppModule {}
