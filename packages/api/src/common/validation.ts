import { type ArgumentMetadata, HttpException, ValidationPipe, type ValidationError } from "@nestjs/common";

/** all messages, prefixed with the path to the field (e.g. "uitvoeringen.0.aantal_plaatsen") */
function messages(errors: ValidationError[], path = ""): string[] {
  return errors.flatMap((error) => {
    const field = path ? `${path}.${error.property}` : error.property;
    const own = Object.values(error.constraints ?? {}).map((message) => `${field}: ${message}`);
    return [...own, ...messages(error.children ?? [], field)];
  });
}

/**
 * Optional DTO fields are class fields, so they exist on the instance as
 * `undefined`. Leave them out, otherwise e.g. assign() would clear `naam`.
 */
function withoutUndefined(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutUndefined);
  if (value && typeof value === "object" && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, withoutUndefined(v)]),
    );
  }
  return value;
}

/**
 * Validates all input against the DTOs in src/dto.
 * - whitelist: fields not in the DTO are dropped (a client cannot send e.g.
 *   wachtlijst, the counters of an uitvoering, or a role)
 * - controllers receive a plain object (not a DTO instance), numbers converted
 * - errors: 400 with the messages as plain text, like the rest of the API
 */
class InputValidationPipe extends ValidationPipe {
  constructor() {
    super({
      whitelist: true,
      exceptionFactory: (errors) => new HttpException(messages(errors).join("\n"), 400),
    });
  }

  override async transform(value: unknown, metadata: ArgumentMetadata) {
    const result = await super.transform(value, metadata);
    // only the request body; leave e.g. @CurrentUser() (a User entity) alone
    return metadata.type === "body" ? withoutUndefined(result) : result;
  }
}

export function validationPipe() {
  return new InputValidationPipe();
}
