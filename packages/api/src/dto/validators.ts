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
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";
import { applyDecorators } from "@nestjs/common";

export const ROLES = ["admin", "speler", "kassa"] as const;

/** most text columns are varchar(255) */
export const DEFAULT_MAX_LENGTH = 255;
/** a `text` column in utf16 holds 65535 bytes: about 32767 characters */
export const TEXT_COLUMN_MAX_LENGTH = 30_000;

const maxLength = (max: number) => MaxLength(max, { message: `mag maximaal ${max} tekens zijn` });

/** required, non-empty text (at most `max` characters) */
export const RequiredText = (max = DEFAULT_MAX_LENGTH) =>
  applyDecorators(IsString({ message: "moet tekst zijn" }), IsNotEmpty({ message: "is verplicht" }), maxLength(max));

/** optional text (may also be null or empty; at most `max` characters) */
export const OptionalText = (max = DEFAULT_MAX_LENGTH) =>
  applyDecorators(
    ValidateIf((_, value) => value !== null && value !== undefined),
    IsString({ message: "moet tekst zijn" }),
    maxLength(max),
  );

export const Email = () =>
  applyDecorators(IsEmail({}, { message: "is geen geldig e-mailadres" }), maxLength(DEFAULT_MAX_LENGTH));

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
