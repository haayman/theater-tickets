<template>
  <div class="aantal">
    <v-icon size="small">mdi-basket-outline</v-icon>
    <span>{{ besteld }}</span>
  </div>
</template>

<script setup lang="ts">
/**
 * Wat er besteld is, links onder in het bestelformulier: de namen van het pakket
 * en de bezorging, in plaats van "1 kaart" (TicketsCount van packages/client).
 */
import type { Reservering } from "~/models";

const { reservering } = defineProps<{ reservering: Reservering }>();

const besteld = computed(() => {
  const regels = reservering.tickets
    .filter((ticket) => +ticket.aantal > 0)
    .map((ticket) => (+ticket.aantal > 1 ? `${ticket.aantal}× ${ticket.prijs.description}` : ticket.prijs.description));
  return regels.length ? regels.join(" + ") : "Nog niets gekozen";
});
</script>

<style lang="scss" scoped>
.aantal {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
