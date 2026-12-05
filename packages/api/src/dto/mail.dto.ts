import { ArrayNotEmpty, IsArray, IsInt } from "class-validator";
import { Type } from "class-transformer";
import { Bool, Optional, RequiredText } from "./validators.js";

export class MailDto {
  @RequiredText()
  subject!: string;

  @RequiredText()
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
