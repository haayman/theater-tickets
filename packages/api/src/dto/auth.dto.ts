import { IsArray, IsOptional, IsString } from "class-validator";
import { RequiredText } from "./validators.js";

export class LoginDto {
  @RequiredText()
  username!: string;

  @RequiredText()
  password!: string;
}

export class CheckPasswordDto {
  @RequiredText()
  password!: string;

  @IsOptional()
  @IsArray({ message: "moet een lijst zijn" })
  @IsString({ each: true, message: "moet een lijst met tekst zijn" })
  userInputs?: string[];
}
