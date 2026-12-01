import { RequiredText } from "./validators.js";

/** webhook van Mollie (form-urlencoded: id=tr_...) */
export class MollieWebhookDto {
  @RequiredText()
  id!: string;
}
