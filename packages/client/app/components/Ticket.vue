<template>
  <div v-if="shouldBeDisplayed" class="ticket-row">
    <Prijs :prijs="ticket.prijs" class="ticket-row__prijs" />
    <ticket-amount v-model="aantal" :max="max" class="ticket-row__amount" />
    <ticket-saldo :ticket="ticket" class="ticket-row__saldo" />
  </div>
</template>

<script setup lang="ts">
import { useVModel } from "@vueuse/core";
import type { Reservering, Ticket } from "~/models";
import type { Rule } from "~/types/rule";

const props = defineProps<{
  ticket: Ticket;
  reservering: Reservering;
  factor: number;
  rules: Rule[];
}>();

const emit = defineEmits<{
  (event: "update:ticket", value: Ticket): void;
}>();

const ticket = useVModel(props, "ticket", emit);

const originalAantal = ref<number>(ticket.value.aantal - ticket.value.aantalTekoop);
const originalTekoop = ref<number>(ticket.value.aantalTekoop);
const { isAuthorized: userIsAuthorized } = useAuth();

/**
 * is de huidige gebruiker gemachtigd deze prijs te bestellen?
 */
const isAuthorized = computed(() => {
  return !ticket.value.prijs.role || userIsAuthorized(ticket.value.prijs.role);
});

/**
 * een anonieme gebruiker kan z'n eigen vrijkaartjes zien
 */
const shouldBeDisplayed = computed(() => isAuthorized.value || originalAantal.value);

const max = computed(() => {
  if (ticket.value.prijs.prijs > 0 || isAuthorized.value) return 8;

  // iemand die de eigen vrijkaartjes aanpast kan alleen omlaag
  return originalAantal.value;
});

const aantal = computed({
  get() {
    return Math.max(ticket.value.aantal - ticket.value.aantalTekoop);
  },
  set(value) {
    if (originalTekoop.value) {
      ticket.value.aantalTekoop = Math.max(originalTekoop.value + originalAantal.value - value, 0);
    }

    ticket.value.aantal = value + ticket.value.aantalTekoop;
  },
});
</script>

<style lang="scss">
/*
 * soort kaart en prijs | aantal | bedrag, met eronder (over de volle breedte)
 * wat al betaald is. Vaste kolommen, zodat de knoppen op hun plek blijven als
 * die regel verschijnt.
 */
.ticket-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 84px;
  grid-template-areas:
    "prijs amount total"
    "payment payment payment";
  align-items: center;
  column-gap: 12px;
  padding: 12px 0;

  & + & {
    border-top: 1px solid var(--tt-border);
  }

  .ticket-row__prijs {
    grid-area: prijs;
  }

  .ticket-row__amount {
    grid-area: amount;
  }

  // de onderdelen van het saldo direct in het raster
  .ticket-summary {
    display: contents;
  }

  .ticket-summary__total {
    grid-area: total;
  }

  .ticket-summary__payment {
    grid-area: payment;
    margin-top: 4px;
  }
}
</style>
