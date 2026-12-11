<template>
  <div class="overzicht">
    <tickets-count :reservering="reservering" />
    <div class="bedragen">
      <div class="totaal money">{{ formatMoney(totaalBedrag) }}</div>
      <transition name="fade">
        <div v-if="betaald" class="betaald">betaald {{ formatMoney(betaald) }}</div>
      </transition>
      <transition name="fade">
        <div v-if="betaald && teBetalen" class="tebetalen">
          {{ saldoTekst }} <span class="money">{{ formatMoney(Math.abs(teBetalen)) }}</span>
        </div>
      </transition>
    </div>
  </div>
</template>
<script setup lang="ts">
import type { Reservering } from "~/models";

const props = defineProps<{
  reservering: Reservering;
}>();

const originalBedrag = ref(0);

const betaald = computed(() =>
  props.reservering.tickets.reduce((totaal, ticket) => totaal + ticket.betaald, 0),
);

const teBetalen = computed(() =>
  props.reservering.tickets.reduce((totaal, ticket) => totaal + ticket.tebetalen, 0),
);

const totaalBedrag = computed(() =>
  props.reservering.tickets.reduce((totaal, ticket) => totaal + ticket.totaal, 0),
);

const saldoTekst = computed(() => {
  if (!props.reservering.id || teBetalen.value === 0) return "bedrag";
  return teBetalen.value < 0 ? "te ontvangen" : "te betalen";
});

onMounted(() => {
  originalBedrag.value = teBetalen.value;
});
</script>

<style lang="scss">
.overzicht {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 16px;

  .bedragen {
    text-align: right;
    font-size: 0.875rem;
  }

  .totaal {
    font-size: 1.5rem;
    line-height: 1.2;
  }
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.5s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
