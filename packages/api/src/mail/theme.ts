import { readFileSync } from "node:fs";
import config from "config";

/** kleuren en lettertype van de organisatie, uit themes/<naam>/theme.json (gedeeld met de site) */
export type Theme = {
  name?: string;
  logo?: string;
  dark: boolean;
  font: string;
  colors: Record<string, string>;
};

let cached: Theme | null | undefined;

/** het thema voor de mails (css/theme.css); null als de app er geen heeft */
export function mailTheme(): Theme | null {
  if (cached === undefined) {
    const file = config.has("theme_file") ? config.get<string | null>("theme_file") : null;
    cached = file ? (JSON.parse(readFileSync(file, "utf8")) as Theme) : null;
  }
  return cached;
}
