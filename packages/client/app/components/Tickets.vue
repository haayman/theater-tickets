<template>
  <div class="tickets">
    <template v-for="ticket in reservering.tickets" :key="ticket.prijs.id">
      <ticket :ticket="ticket" :reservering="reservering" :factor="factor" :rules="rules" />
    </template>
    <v-text-field v-model="aantal" type="hidden" :rules="rules" variant="plain" hide-details="auto" class="tickets__validation">
      <template #message="{ message }">
        <div class="tickets__hint">
          <v-icon size="small" icon="mdi-ticket-outline" />
          {{ message }}
        </div>
      </template>
    </v-text-field>
  </div>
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
.tickets__validation {
  .v-input__control {
    display: none;
  }

  // geen kleine rode regel, maar een vlak in de kleur van de site
  .v-input__details {
    padding: 0;
    margin-top: 8px;
  }

  .v-messages {
    color: inherit;
    opacity: 1;
    font-size: inherit;
    min-height: 0;
  }
}

.tickets__hint {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: var(--tt-radius-small);
  background: var(--tt-tint);
  color: rgb(var(--v-theme-on-surface));
  font-size: 0.95rem;
  line-height: 1.4;

  .v-icon {
    color: rgb(var(--v-theme-primary));
  }
}
</style>
