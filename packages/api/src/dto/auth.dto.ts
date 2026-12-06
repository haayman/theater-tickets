import { ArrayMaxSize, IsArray, IsOptional, IsString, MaxLength } from "class-validator";
import { DEFAULT_MAX_LENGTH, RequiredText } from "./validators.js";

export class LoginDto {
  @RequiredText()
  username!: string;

  @RequiredText()
  password!: string;
}

export class CheckPasswordDto {
  @RequiredText()
  password!: string;

  // naam, e-mail en gebruikersnaam van het formulier
  @IsOptional()
  @IsArray({ message: "moet een lijst zijn" })
  @ArrayMaxSize(10, { message: "mag maximaal 10 waarden bevatten" })
  @IsString({ each: true, message: "moet een lijst met tekst zijn" })
  @MaxLength(DEFAULT_MAX_LENGTH, { each: true, message: `mag maximaal ${DEFAULT_MAX_LENGTH} tekens per waarde zijn` })
  userInputs?: string[];
}
