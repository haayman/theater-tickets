/**
 * Kleine vervangers voor `#imports` / `#components`, zodat tests draaien zonder
 * de volledige Nuxt-app. De echte waarden zet nuxtGlobals() (helpers/vue.ts).
 */
import { defineComponent, h } from "vue";

export const defineNuxtPlugin = <T>(plugin: T) => plugin;
export const defineNuxtRouteMiddleware = <T>(middleware: T) => middleware;

/**
 * <NuxtLink to="..."> als gewone link. Met `custom` krijgt de slot
 * `navigate()`, die naar de (nep-)router van nuxtGlobals navigeert.
 */
export const NuxtLink = defineComponent({
  name: "NuxtLink",
  props: { to: { type: [String, Object], required: true }, custom: Boolean },
  setup(props, { slots }) {
    const href = typeof props.to === "string" ? props.to : JSON.stringify(props.to);
    const navigate = () => (globalThis as unknown as { useRouter(): { push(to: unknown): void } }).useRouter().push(props.to);
    return () => (props.custom ? slots.default?.({ navigate, href }) : h("a", { href }, slots.default?.()));
  },
});

/**
 * Alle componenten uit app/components onder de naam die Nuxt gebruikt:
 * het pad zonder "components/", als PascalCase aan elkaar
 * (beheer/voorstelling/Edit.vue → BeheerVoorstellingEdit). Gebruik in
 * mount(): `global: { components: nuxtComponents }`.
 */
const bestanden = import.meta.glob<{ default: unknown }>("../../app/components/**/*.vue", { eager: true });

const pascal = (deel: string) => deel.charAt(0).toUpperCase() + deel.slice(1);

export const nuxtComponents: Record<string, unknown> = Object.fromEntries(
  Object.entries(bestanden).map(([pad, module]) => {
    const delen = pad
      .replace(/^.*\/app\/components\//, "")
      .replace(/\.vue$/, "")
      .split("/")
      .map(pascal);
    // Nuxt laat een herhaald voorvoegsel weg: reserveren/ReserverenNaam → ReserverenNaam
    const naam = delen.reduce((acc, deel) => (deel.startsWith(acc) ? deel : acc + deel), "");
    return [naam, module.default];
  }),
);
