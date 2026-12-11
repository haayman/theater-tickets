<template>
  <div class="aantal">
    <v-icon size="small">mdi-ticket-outline</v-icon>
    <span>{{ aantalKaarten }} {{ kaarten(aantalKaarten) }}</span>
    <transition name="fade">
      <span v-if="aantalTekoop" class="tekoop">
        waarvan {{ aantalTekoop }} {{ kaarten(aantalTekoop) }} in de verkoop {{ staan }}
      </span>
    </transition>
  </div>
</template>

<script setup lang="ts">
/**
 * Wat er besteld is, links onder in het bestelformulier (in TicketsSummary).
 * Een eigen component, zodat een laag (bv. client-oliebollen) het kan vervangen.
 */
import type { Reservering } from "~/models";

const { reservering } = defineProps<{ reservering: Reservering }>();

const aantalKaarten = computed(() =>
  reservering.tickets.reduce((aantal, ticket) => aantal + +ticket.aantal, 0),
);

const aantalTekoop = computed(() =>
  reservering.tickets.reduce((aantal, ticket) => aantal + +ticket.aantalTekoop, 0),
);

const staan = computed(() => (aantalTekoop.value === 1 ? "staat" : "staan"));

function kaarten(aantal: number) {
  return aantal === 1 ? "kaart" : "kaarten";
}
</script>

<style lang="scss" scoped>
.aantal {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
}

.tekoop {
  flex-basis: 100%;
  font-size: 0.875rem;
  opacity: 0.7;
}
</style>
