/**
 * Nuxt-auto-imports als globals, voor code die ze zonder import gebruikt.
 *
 * Echt: de Vue-API's (ref, computed, …) en useNotifyBus.
 * Nep, met vaste waarden die een suite kan overschrijven:
 * - useRuntimeConfig: dezelfde public-config als nuxt.config (api.base "/api")
 * - useAppConfig: de standaardteksten (app/utils/texts.ts)
 * - useRouter/useRoute: een router die alleen bijhoudt waarheen genavigeerd wordt
 * - useCookie en useState: een ref per naam
 * - navigateTo: registreert de bestemming (navigatedTo) en de opties (navigateOptions)
 * - $fetch: vi.fn(), standaard zonder antwoord
 * - useAPI: get/post/put/del als vi.fn(); geef per test een antwoord met
 *   bv. `api.get.mockResolvedValue(...)`
 * Echt: useAuth (op localStorage), useSiteTheme (op useState), useServerChanges (met een nep-EventSource,
 * te bedienen via `serverEvents`) en de utils (formatMoney, required, …).
 */
import * as Vue from "vue";
import { mount } from "@vue/test-utils";
import { vi, type Mock } from "vitest";
import { NOTIFY_EVENT_BUS_KEY, useNotifyBus } from "../../app/composables/useNotifyBus";
import { useAuth } from "../../app/composables/useAuth";
import { useSiteTheme } from "../../app/composables/useSiteTheme";
import { useServerChanges } from "../../app/composables/useServerChanges";
import * as filters from "../../app/utils/filters";
import * as dateListUtils from "../../app/utils/formatDateList";
import * as plainTextUtils from "../../app/utils/plainTextToHtml";
import * as paymentStatusUtils from "../../app/utils/paymentStatus";
import * as validation from "../../app/utils/validation";
import * as parseErrorUtils from "../../app/utils/parseError";
import * as apiErrorUtils from "../../app/utils/apiError";
import { defaultTexts } from "../../app/utils/texts";
import { fakeServerEvents } from "./eventSource";

export const runtimeConfig = {
  public: {
    api: {
      base: "/api",
      routes: { auth: { login: "/auth/login" }, profile: { index: "/auth/me" } },
    },
    teruggave_termijn: "14",
  },
};

export interface FakeApi {
  get: Mock;
  post: Mock;
  put: Mock;
  del: Mock;
}

export interface FakeRouter {
  push: Mock;
  replace: Mock;
  back: Mock;
  /** route → { href }; standaard het pad als tekst */
  resolve: Mock;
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
    "useId",
    "useTemplateRef",
    "onErrorCaptured",
  ] as const) {
    vi.stubGlobal(name, Vue[name]);
  }

  const router: FakeRouter = {
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    resolve: vi.fn((to: unknown) => ({ href: typeof to === "string" ? to : JSON.stringify(to) })),
  };
  const navigatedTo: unknown[] = [];
  const navigateOptions: unknown[] = [];
  const cookies = new Map<string, Vue.Ref>();
  const states = new Map<string, Vue.Ref>();

  vi.stubGlobal("useRuntimeConfig", () => runtimeConfig);
  vi.stubGlobal("useRouter", () => router);
  vi.stubGlobal("useRoute", () => route);
  vi.stubGlobal("useCookie", (name: string) => {
    if (!cookies.has(name)) cookies.set(name, Vue.ref(null));
    return cookies.get(name);
  });
  vi.stubGlobal("useState", (name: string, init?: () => unknown) => {
    if (!states.has(name)) states.set(name, Vue.ref(init?.()));
    return states.get(name);
  });
  vi.stubGlobal("navigateTo", (to: unknown, options?: unknown) => {
    navigatedTo.push(to);
    navigateOptions.push(options);
    return to;
  });
  vi.stubGlobal("defineNuxtRouteMiddleware", <T>(m: T) => m);
  vi.stubGlobal("defineNuxtPlugin", <T>(p: T) => p);
  vi.stubGlobal("definePageMeta", () => {});
  vi.stubGlobal("onBeforeRouteLeave", vi.fn());
  vi.stubGlobal("useNotifyBus", useNotifyBus);
  vi.stubGlobal("NOTIFY_EVENT_BUS_KEY", NOTIFY_EVENT_BUS_KEY);
  vi.stubGlobal("$fetch", vi.fn());

  const api: FakeApi = { get: vi.fn(), post: vi.fn(), put: vi.fn(), del: vi.fn() };
  vi.stubGlobal("useAppConfig", () => ({ texts: defaultTexts }));
  vi.stubGlobal("useAPI", () => api);
  vi.stubGlobal("useAuth", useAuth);
  vi.stubGlobal("useSiteTheme", useSiteTheme);
  vi.stubGlobal("useServerChanges", useServerChanges);
  const serverEvents = fakeServerEvents();
  for (const [name, fn] of Object.entries({ ...filters, ...dateListUtils, ...plainTextUtils, ...paymentStatusUtils, ...validation, ...parseErrorUtils, ...apiErrorUtils })) {
    vi.stubGlobal(name, fn);
  }

  return { router, route, navigatedTo, navigateOptions, cookies, api, serverEvents };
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
