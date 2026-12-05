/**
 * Nominaal type (ook wel "opaque type" of "branding"): een string met een
 * merkje, zodat TypeScript hem niet verwisselt met een gewone string.
 *
 * @see https://evertpot.com/opaque-ts-types/
 */
declare const __brand: unique symbol;
export type Nominal<T, K> = T & { [__brand]: K };
