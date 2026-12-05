import { Global, Inject, Module, OnModuleInit } from "@nestjs/common";
import config from "config";
import { type IMollieClient, MOLLIE_CLIENT, setMollieClient } from "./mollie-client.js";
import { MollieSdkClient } from "./mollie-sdk-client.js";

@Global()
@Module({
  providers: [
    {
      provide: MOLLIE_CLIENT,
      useFactory: (): IMollieClient => new MollieSdkClient(config.get("payment.mollie_key")),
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
