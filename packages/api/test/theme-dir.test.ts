/**
 * De API vindt het thema van de organisatie via THEME_DIR (config/default.js):
 * theme.json voor de kleuren van de mails en emails/ voor eigen templates. De
 * config wordt eenmaal per proces geladen, dus elke situatie draait in een eigen
 * node-proces met het echte thema themes/semprecrescendo.
 */
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const configDir = resolve(import.meta.dirname, "../config");
const themeDir = resolve(import.meta.dirname, "../../../themes/semprecrescendo");

/** theme_file en email_roots zoals de API ze ziet met deze omgeving */
function themeConfig(env: Record<string, string>) {
  const output = execFileSync(
    process.execPath,
    ["-e", 'const c = require("config"); console.log(JSON.stringify({ themeFile: c.get("theme_file"), emailRoots: c.get("email_roots") }))'],
    { cwd: resolve(import.meta.dirname, ".."), env: { PATH: process.env.PATH, NODE_ENV: "test", NODE_CONFIG_DIR: configDir, SUPPRESS_NO_CONFIG_WARNING: "1", ...env }, encoding: "utf8" },
  );
  return JSON.parse(output) as { themeFile: string | null; emailRoots: string[] };
}

describe("thema van de organisatie in de API", () => {
  it("met THEME_DIR: theme.json en de mailtemplates van het thema, vóór de gedeelde", () => {
    const { themeFile, emailRoots } = themeConfig({ THEME_DIR: themeDir });
    expect(themeFile).toBe(resolve(themeDir, "theme.json"));
    expect(emailRoots).toEqual([resolve(themeDir, "emails"), resolve(configDir, "../emails")]);
  });

  it("zonder THEME_DIR: geen thema en alleen de gedeelde mailtemplates", () => {
    const { themeFile, emailRoots } = themeConfig({});
    expect(themeFile).toBeNull();
    expect(emailRoots).toEqual([resolve(configDir, "../emails")]);
  });
});
