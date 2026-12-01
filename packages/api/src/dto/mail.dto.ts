import { ArrayNotEmpty, IsArray, IsInt, ValidateIf } from "class-validator";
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

  /** verplicht als het geen test is */
  @ValidateIf((dto: MailDto) => !dto.test)
  @IsArray({ message: "kies minstens één uitvoering" })
  @ArrayNotEmpty({ message: "kies minstens één uitvoering" })
  @Type(() => Number)
  @IsInt({ each: true, message: "moet een lijst met uitvoering-id's zijn" })
  uitvoeringIds?: number[];
}
