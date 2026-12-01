/**
 * Kleine vervangers voor `#imports` / `#components`, zodat tests draaien zonder
 * de volledige Nuxt-app. De echte waarden zet nuxtGlobals() (helpers/vue.ts).
 */
import { defineComponent, h } from "vue";

export const defineNuxtPlugin = <T>(plugin: T) => plugin;
export const defineNuxtRouteMiddleware = <T>(middleware: T) => middleware;

/** <NuxtLink to="..."> als gewone link */
export const NuxtLink = defineComponent({
  name: "NuxtLink",
  props: ["to"],
  setup(props, { slots }) {
    return () => h("a", { href: typeof props.to === "string" ? props.to : JSON.stringify(props.to) }, slots.default?.());
  },
});
