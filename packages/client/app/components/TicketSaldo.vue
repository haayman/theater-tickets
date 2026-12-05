<template>
  <div class="ticket-summary">
    <div class="ticket-summary__total money">{{ formatMoney(ticket.totaal) }}</div>
    <div v-if="ticket.betaald" class="ticket-summary__payment">
      betaald {{ formatMoney(ticket.betaald) }}
      <template v-if="ticket.tebetalen">
        · {{ saldoTekst }} <span class="money">{{ formatMoney(Math.abs(ticket.tebetalen)) }}</span>
      </template>
    </div>
  </div>
</template>
<script setup lang="ts">
import type { Ticket } from "~/models";

const props = defineProps<{
  ticket: Ticket;
}>();

const saldoTekst = computed(() => (props.ticket.tebetalen >= 0 ? "te betalen" : "te ontvangen"));
</script>

<style lang="scss">
.money {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.ticket-summary__total {
  text-align: right;
}

.ticket-summary__payment {
  font-size: 0.85rem;
  text-align: right;
  opacity: 0.85;
}
</style>
