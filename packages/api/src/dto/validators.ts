/**
 * Shared decorators for the DTOs. The messages are Dutch (shown to users).
 */
import { Transform, Type } from "class-transformer";
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsString,
  Min,
  ValidateIf,
} from "class-validator";
import { applyDecorators } from "@nestjs/common";

export const ROLES = ["admin", "speler", "kassa"] as const;

/** required, non-empty text */
export const RequiredText = () =>
  applyDecorators(IsString({ message: "moet tekst zijn" }), IsNotEmpty({ message: "is verplicht" }));

/** optional text (may also be null or empty) */
export const OptionalText = () =>
  applyDecorators(
    ValidateIf((_, value) => value !== null && value !== undefined),
    IsString({ message: "moet tekst zijn" }),
  );

export const Email = () => applyDecorators(IsEmail({}, { message: "is geen geldig e-mailadres" }));

/** integer (also when sent as text from a form field) */
export const Int = (minimum?: number) =>
  applyDecorators(
    Type(() => Number),
    IsInt({ message: "moet een geheel getal zijn" }),
    ...(minimum === undefined ? [] : [Min(minimum, { message: `moet minimaal ${minimum} zijn` })]),
  );

/** amount or other number (also when sent as text from a form field) */
export const Numeric = (minimum?: number) =>
  applyDecorators(
    Type(() => Number),
    IsNumber({}, { message: "moet een getal zijn" }),
    ...(minimum === undefined ? [] : [Min(minimum, { message: `moet minimaal ${minimum} zijn` })]),
  );

/** date/time as ISO text (that is how a Date arrives via JSON) */
export const IsoDate = () => applyDecorators(IsDateString({}, { message: "is geen geldige datum" }));

export const Bool = () => applyDecorators(IsBoolean({ message: "moet true of false zijn" }));

export const UserRole = () =>
  applyDecorators(IsIn(ROLES, { message: `moet een van ${ROLES.join(", ")} zijn` }));

/** optional field: undefined and null skip the other checks */
export const Optional = () => ValidateIf((_, value) => value !== null && value !== undefined);

/** "" becomes null (empty choice in a form) */
export const EmptyToNull = () => Transform(({ value }) => (value === "" ? null : value));
