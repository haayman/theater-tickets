import { Type } from "class-transformer";
import { IsArray, IsIn, ValidateNested } from "class-validator";
import { IsoDate, Int, Numeric, Bool, EmptyToNull, OptionalText, Optional, ROLES, RequiredText, TEXT_COLUMN_MAX_LENGTH } from "./validators.js";

export class PrijsDto {
  /** bestaande prijs; zonder id wordt hij aangemaakt */
  @Optional()
  @Int()
  id?: number;

  @RequiredText()
  description!: string;

  @Numeric(0)
  prijs!: number;

  /** alleen te bestellen door deze rol (bv. vrijkaartjes) */
  @EmptyToNull()
  @Optional()
  @IsIn(ROLES, { message: `moet leeg of een van ${ROLES.join(", ")} zijn` })
  role?: string | null;
}

export class UitvoeringDto {
  /** bestaande uitvoering; zonder id wordt hij aangemaakt */
  @Optional()
  @Int()
  id?: number;

  @IsoDate()
  aanvang!: string;

  @IsoDate()
  deur_open!: string;

  @Int(1)
  aantal_plaatsen!: number;

  @OptionalText()
  extra_text?: string | null;
}

export class VoorstellingDto {
  @RequiredText()
  title!: string;

  // rich text (HTML) in een text-kolom
  @RequiredText(TEXT_COLUMN_MAX_LENGTH)
  description!: string;

  @Optional()
  @Bool()
  active?: boolean;

  @OptionalText()
  url?: string | null;

  @OptionalText()
  locatie?: string | null;

  @OptionalText()
  opmerkingen?: string | null;

  @OptionalText()
  poster?: string | null;

  @OptionalText()
  thumbnail?: string | null;

  @IsArray({ message: "moet een lijst zijn" })
  @ValidateNested({ each: true })
  @Type(() => PrijsDto)
  prijzen!: PrijsDto[];

  @IsArray({ message: "moet een lijst zijn" })
  @ValidateNested({ each: true })
  @Type(() => UitvoeringDto)
  uitvoeringen!: UitvoeringDto[];
}
