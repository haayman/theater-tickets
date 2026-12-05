/**
 * Toegankelijkheid controleren met axe-core, in jsdom.
 *
 * Wat dit vangt: namen en labels (knoppen, invoervelden, keuzerondjes),
 * rollen en ARIA-attributen, de volgorde van koppen, alt-teksten.
 * Wat niet: kleurcontrast. jsdom berekent geen opmaak; dat controleer je in
 * een echte browser (zie de skill tests-schrijven).
 *
 * Let op: Vuetify is in componenttests vervangen door stubs (helpers/ui.ts).
 * axe beoordeelt dus onze eigen html plus die stubs; een melding over een
 * stub los je op in de stub, zodat die net zo toegankelijk is als Vuetify.
 */
import axe from "axe-core";
import type { VueWrapper } from "@vue/test-utils";

/** regels die in jsdom of voor een losse component niet zinvol zijn */
const DISABLED_RULES = {
  // geen opmaak in jsdom
  "color-contrast": { enabled: false },
  // een losse component staat niet in een pagina met landmarks of een h1
  region: { enabled: false },
  "landmark-one-main": { enabled: false },
  "page-has-heading-one": { enabled: false },
};

/** de meldingen van axe als leesbare regels: "regel: uitleg (element)" */
export async function axeViolations(wrapper: VueWrapper): Promise<string[]> {
  const result = await axe.run(wrapper.element as Element, {
    runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"],
    rules: DISABLED_RULES,
  });
  return result.violations.flatMap((violation) =>
    violation.nodes.map((node) => `${violation.id}: ${violation.help} (${node.target.join(" ")})`),
  );
}
