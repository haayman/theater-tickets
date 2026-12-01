<template>
  <v-container class="tickets">
    <template v-for="(ticket, index) in reservering.tickets" :key="ticket.prijs.id">
      <v-divider v-if="index" class="mb-3" />
      <ticket
        :ticket="ticket"
        :reservering="reservering"
        :factor="factor"
        :rules="rules"
      />
    </template>
    <v-text-field v-model="aantal" type="hidden" :rules="rules" variant="solo" />
  </v-container>
</template>

<script setup lang="ts">
import type { Reservering } from "~/models";
import type { Rule } from "~/types/rule";

const props = defineProps<{
  reservering: Reservering;
  rules: Rule[];
}>();


const aantal = computed(() =>
  props.reservering.tickets.reduce((aantal, t) => aantal + +t.aantal, 0),
);

const totaalBedrag = computed(() =>
  props.reservering.tickets.reduce((totaal, t) => totaal + t.tebetalen, 0),
);

const saldoTekst = computed(() => {
  if (!props.reservering.id || totaalBedrag.value === 0) return "bedrag";
  return totaalBedrag.value < 0 ? "teruggave" : "bijbetalen";
});

const factor = computed(() => (saldoTekst.value === "teruggave" ? -1 : 1));
</script>
<style lang="scss">
.tickets {
  .totaal {
    font-size: large;
  }
}
</style>
