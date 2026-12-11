<template>
  <div class="reserveren-formulier">
    <section class="booking-card__section">
      <h3 class="tt-section-title">{{ voorstelling.uitvoeringen.length === 1 ? "Datum" : "Kies een datum" }}</h3>
      <ReserverenUitvoeringen :reservering="reservering" :voorstelling="voorstelling" :display-errors="displayErrors" />
    </section>

    <section class="booking-card__section">
      <h3 class="tt-section-title">Kaarten</h3>
      <tickets :reservering="reservering" :rules="rules.aantal" />
    </section>

    <section class="booking-card__section">
      <h3 class="tt-section-title">Je gegevens</h3>
      <ReserverenNaam :reservering="reservering" :display-errors="displayErrors" :rules="rules" />
      <ReserverenOpmerkingen :reservering="reservering" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { useVModel } from "@vueuse/core";
import type { Reservering } from "~/models/Reservering";
import type { Voorstelling } from "~/models/Voorstelling";
import type { Rule } from "~/types/rule";

/**
 * Wat de bezoeker kiest en invult: datum, kaarten en gegevens. Opslaan,
 * betalen, de wachtlijst en het totaal regelt Reserveren.vue eromheen.
 *
 * Een organisatie met een ander bestelformulier (een Nuxt-laag, bv.
 * packages/client-oliebollen) vervangt alleen dit component, met dezelfde
 * props: de velden vallen onder het formulier van Reserveren.vue, dus hun
 * rules tellen mee bij het versturen.
 */
const props = defineProps<{
  voorstelling: Voorstelling;
  reservering: Reservering;
  /** controles op naam, e-mail en het aantal kaarten (dat hangt af van de wachtlijst) */
  rules: { naam: Rule[]; email: Rule[]; aantal: Rule[] };
  displayErrors: Record<string, string>;
}>();

const emit = defineEmits<{
  (e: "update:reservering", reservering: Reservering): void;
}>();

const reservering = useVModel(props, "reservering", emit);
</script>

<style scoped>
.booking-card__section {
  padding-bottom: 20px;
  margin-bottom: 20px;
  border-bottom: 1px solid var(--tt-border);
}
</style>
