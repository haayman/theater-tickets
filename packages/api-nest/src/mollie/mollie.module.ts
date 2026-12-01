import { Global, Inject, Module, OnModuleInit } from "@nestjs/common";
import { createMollieClient } from "@mollie/api-client";
import config from "config";
import { type IMollieClient, MOLLIE_CLIENT, setMollieClient } from "./mollie-client.js";

@Global()
@Module({
  providers: [
    {
      provide: MOLLIE_CLIENT,
      useFactory: (): IMollieClient => {
        const client = createMollieClient({ apiKey: config.get("payment.mollie_key") });
        return client as unknown as IMollieClient;
      },
    },
  ],
  exports: [MOLLIE_CLIENT],
})
export class MollieModule implements OnModuleInit {
  constructor(@Inject(MOLLIE_CLIENT) private readonly client: IMollieClient) {}

  onModuleInit() {
    setMollieClient(this.client);
  }
}
