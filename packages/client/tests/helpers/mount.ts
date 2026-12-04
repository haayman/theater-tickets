/**
 * Standaard mount-opties voor componenttests:
 * - Vuetify-stubs (helpers/ui) en alle eigen componenten onder hun Nuxt-naam
 * - de auto-geïmporteerde utils ook voor templates (formatMoney, formatDate, …)
 * - $vuetify.display: standaard een groot scherm (mdAndUp)
 */
import type { MountingOptions } from "@vue/test-utils";
import * as filters from "../../app/utils/filters";
import * as dateListUtils from "../../app/utils/formatDateList";
import * as validation from "../../app/utils/validation";
import * as parseErrorUtils from "../../app/utils/parseError";
import * as paymentStatusUtils from "../../app/utils/paymentStatus";
import { NuxtLink, nuxtComponents } from "./nuxt";
import { uiStubs } from "./ui";

type GlobalOptions = NonNullable<MountingOptions<unknown>["global"]>;

export function mountOptions({ groot = true } = {}): GlobalOptions {
  return {
    stubs: uiStubs,
    components: { ...nuxtComponents, NuxtLink } as GlobalOptions["components"],
    mocks: {
      ...filters,
      ...dateListUtils,
      ...validation,
      ...parseErrorUtils,
      ...paymentStatusUtils,
      $vuetify: { display: { mdAndUp: groot, smAndDown: !groot, mobile: !groot } },
    },
  };
}
