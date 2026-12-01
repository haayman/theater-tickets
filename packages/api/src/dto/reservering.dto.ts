import { Type } from "class-transformer";
import { IsArray, ValidateNested } from "class-validator";
import { Email, Int, OptionalText, Optional, RequiredText } from "./validators.js";

/** alleen het id telt; de echte prijs wordt uit de database gehaald */
export class PrijsRefDto {
  @Int()
  id!: number;
}

export class TicketDto {
  @ValidateNested()
  @Type(() => PrijsRefDto)
  prijs!: PrijsRefDto;

  @Int(0)
  aantal!: number;
}

export class CreateReserveringDto {
  @RequiredText()
  naam!: string;

  @Email()
  email!: string;

  /** id van de uitvoering */
  @Int()
  uitvoering!: number;

  @IsArray({ message: "moet een lijst zijn" })
  @ValidateNested({ each: true })
  @Type(() => TicketDto)
  tickets!: TicketDto[];

  @OptionalText()
  opmerking?: string | null;

  @OptionalText()
  opmerking_gebruiker?: string | null;
}

/** wijzigen: alles behalve de tickets optioneel (wachtlijst, status, ingenomen zet de API zelf) */
export class UpdateReserveringDto {
  @Optional()
  @RequiredText()
  naam?: string;

  @Optional()
  @Email()
  email?: string;

  @Optional()
  @Int()
  uitvoering?: number;

  @IsArray({ message: "moet een lijst zijn" })
  @ValidateNested({ each: true })
  @Type(() => TicketDto)
  tickets!: TicketDto[];

  @OptionalText()
  opmerking?: string | null;

  @OptionalText()
  opmerking_gebruiker?: string | null;
}
