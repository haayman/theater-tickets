<template>
  <div class="reserveren-formulier">
    <section class="booking-card__section">
      <h3 class="tt-section-title">Ik bestel</h3>
      <v-radio-group v-model="pakket" :rules="[required]" hide-details="auto">
        <v-radio
          v-for="ticket in pakketten"
          :key="ticket.prijs.id"
          :label="`${ticket.prijs.description}: ${formatMoney(ticket.prijs.prijs)}`"
          :value="ticket.prijs.id"
        />
      </v-radio-group>
    </section>

    <section v-if="bezorging" class="booking-card__section">
      <h3 class="tt-section-title">Ophalen of bezorgen?</h3>
      <v-radio-group v-model="bezorgen" :rules="[gekozenRule]" hide-details="auto">
        <v-radio :label="ophalenLabel" :value="false" />
        <v-radio :label="`${bezorging.prijs.description} (+ ${formatMoney(bezorging.prijs.prijs)})`" :value="true" />
      </v-radio-group>

      <v-textarea
        v-if="bezorgen"
        v-model="reservering.opmerking_gebruiker"
        label="Adres"
        autocomplete="street-address"
        rows="2"
        auto-grow
        :rules="[required]"
        class="mt-4"
      />
    </section>

    <section class="booking-card__section">
      <h3 class="tt-section-title">Je gegevens</h3>
      <ReserverenNaam :reservering="reservering" :display-errors="displayErrors" :rules="rules" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { useVModel } from "@vueuse/core";
import type { Ticket } from "~/models";
import type { Reservering } from "~/models/Reservering";
import type { Voorstelling } from "~/models/Voorstelling";
import type { Rule } from "~/types/rule";

/**
 * Het bestelformulier van de oliebollenactie, in plaats van ReserverenFormulier
 * van packages/client (zelfde props). De prijzen staan in het beheer:
 * - elke prijs is een pakket (bv. "2 zakken oliebollen"); je kiest er één;
 * - een prijs met "bezorg" in de naam is de bezorging, met een adres (in
 *   opmerking_gebruiker, het veld van de bezoeker).
 * De afhaaldag is de enige uitvoering; Reserveren.vue kiest die zelf. Uitleg,
 * ophaalplek en tijden staan bij de voorstelling (links op de pagina).
 */
const props = defineProps<{
  voorstelling: Voorstelling;
  reservering: Reservering;
  rules: { naam: Rule[]; email: Rule[]; aantal: Rule[] };
  displayErrors: Record<string, string>;
}>();

const emit = defineEmits<{
  (e: "update:reservering", reservering: Reservering): void;
}>();

const reservering = useVModel(props, "reservering", emit);

const isBezorging = (ticket: Ticket) => /bezorg/i.test(ticket.prijs.description);

const pakketten = computed(() => reservering.value.tickets.filter((ticket) => !isBezorging(ticket)));
const bezorging = computed(() => reservering.value.tickets.find(isBezorging));

const ophalenLabel = computed(() => {
  const uitvoering = reservering.value.uitvoering;
  return uitvoering ? `Ik haal het op (${formatDate(uitvoering.aanvang, "EEEE d MMMM")})` : "Ik haal het op";
});

/** het gekozen pakket: de prijs met een aantal */
const pakket = computed({
  get: () => pakketten.value.find((ticket) => ticket.aantal > 0)?.prijs.id ?? null,
  set: (prijsId) => {
    for (const ticket of pakketten.value) ticket.aantal = ticket.prijs.id === prijsId ? 1 : 0;
  },
});

/** ophalen is false: required zou dat als niet ingevuld zien */
const gekozenRule = (value: boolean | null) => value !== null || "Kies ophalen of bezorgen";

/** de bezoeker heeft ophalen of bezorgen gekozen */
const gekozen = ref(false);

/**
 * null zolang er niets gekozen is. Een bestaande bestelling zonder bezorging is
 * ophalen; een nieuwe moet nog kiezen.
 */
const bezorgen = computed({
  get: () => {
    if (!bezorging.value) return null;
    if (bezorging.value.aantal > 0) return true;
    return reservering.value.id || gekozen.value ? false : null;
  },
  set: (value) => {
    gekozen.value = true;
    if (bezorging.value) bezorging.value.aantal = value ? 1 : 0;
    // het adres alleen bij bezorgen
    if (!value) reservering.value.opmerking_gebruiker = "";
  },
});
</script>

<style scoped>
.booking-card__section {
  padding-bottom: 20px;
  margin-bottom: 20px;
  border-bottom: 1px solid var(--tt-border);
}
</style>
