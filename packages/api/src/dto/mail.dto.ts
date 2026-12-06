import { ArrayNotEmpty, IsArray, IsInt } from "class-validator";
import { Type } from "class-transformer";
import { Bool, Optional, RequiredText } from "./validators.js";

/** de HTML van een mail (de body van een verzoek is hoe dan ook max 100 kB) */
const MAIL_CONTENT_MAX_LENGTH = 100_000;

export class MailDto {
  @RequiredText()
  subject!: string;

  // HTML van de mail-editor (wordt niet opgeslagen)
  @RequiredText(MAIL_CONTENT_MAX_LENGTH)
  content!: string;

  /** alleen naar de ingelogde gebruiker, en de mail als antwoord */
  @Optional()
  @Bool()
  test?: boolean;

  /** bij een test: alleen het voorbeeld teruggeven, niets versturen */
  @Optional()
  @Bool()
  previewOnly?: boolean;

  /** ook bij een test: de velden komen dan uit een reservering hiervan */
  @IsArray({ message: "kies minstens één uitvoering" })
  @ArrayNotEmpty({ message: "kies minstens één uitvoering" })
  @Type(() => Number)
  @IsInt({ each: true, message: "moet een lijst met uitvoering-id's zijn" })
  uitvoeringIds?: number[];
}
