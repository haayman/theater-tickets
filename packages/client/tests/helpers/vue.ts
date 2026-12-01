/**
 * Nuxt-auto-imports als globals, voor code die ze zonder import gebruikt.
 *
 * Echt: de Vue-API's (ref, computed, …) en useNotifyBus.
 * Nep, met vaste waarden die een suite kan overschrijven:
 * - useRuntimeConfig: dezelfde public-config als nuxt.config (api.base "/api")
 * - useRouter/useRoute: een router die alleen bijhoudt waarheen genavigeerd wordt
 * - useCookie: een ref per naam
 * - navigateTo: registreert de bestemming
 * - $fetch: vi.fn(), standaard zonder antwoord
 */
import * as Vue from "vue";
import { mount } from "@vue/test-utils";
import { vi } from "vitest";
import { useNotifyBus } from "../../app/composables/useNotifyBus";

export const runtimeConfig = {
  public: {
    api: {
      base: "/api",
      routes: { auth: { login: "/auth/login" }, profile: { index: "/auth/me" } },
    },
    client: "semprecrescendo",
    logo: undefined,
    teruggave_termijn: "14",
  },
};

export interface FakeRouter {
  push: ReturnType<typeof vi.fn>;
  replace: ReturnType<typeof vi.fn>;
  back: ReturnType<typeof vi.fn>;
}

export function nuxtGlobals({ route = { params: {}, query: {}, name: "index" } as Record<string, unknown> } = {}) {
  for (const name of [
    "ref",
    "computed",
    "watch",
    "watchEffect",
    "reactive",
    "readonly",
    "onMounted",
    "onUnmounted",
    "onBeforeUnmount",
    "nextTick",
    "toRef",
    "toRefs",
    "inject",
    "provide",
    "shallowRef",
    "unref",
    "defineComponent",
  ] as const) {
    vi.stubGlobal(name, Vue[name]);
  }

  const router: FakeRouter = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };
  const navigatedTo: unknown[] = [];
  const cookies = new Map<string, Vue.Ref>();

  vi.stubGlobal("useRuntimeConfig", () => runtimeConfig);
  vi.stubGlobal("useRouter", () => router);
  vi.stubGlobal("useRoute", () => route);
  vi.stubGlobal("useCookie", (name: string) => {
    if (!cookies.has(name)) cookies.set(name, Vue.ref(null));
    return cookies.get(name);
  });
  vi.stubGlobal("navigateTo", (to: unknown) => {
    navigatedTo.push(to);
    return to;
  });
  vi.stubGlobal("defineNuxtRouteMiddleware", <T>(m: T) => m);
  vi.stubGlobal("definePageMeta", () => {});
  vi.stubGlobal("useNotifyBus", useNotifyBus);
  vi.stubGlobal("$fetch", vi.fn());

  return { router, route, navigatedTo, cookies };
}

/** voer een composable uit binnen een component (voor lifecycle/inject) */
export function withSetup<T>(setup: () => T) {
  let value!: T;
  const wrapper = mount(
    Vue.defineComponent({
      setup() {
        value = setup();
        return () => null;
      },
    }),
  );
  return { value, wrapper };
}
