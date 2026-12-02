<template>
  <div class="overzicht">
    <div class="aantal">
      <v-icon size="small">mdi-ticket-outline</v-icon>
      <span>{{ aantalKaarten }} {{ kaarten(aantalKaarten) }}</span>
      <transition name="fade">
        <span v-if="aantalTekoop" class="tekoop">
          waarvan {{ aantalTekoop }} {{ kaarten(aantalTekoop) }} in de verkoop {{ staan }}
        </span>
      </transition>
    </div>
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

const originalAantal = ref(0);
const originalBedrag = ref(0);
const originalTekoop = ref(0);

const aantalKaarten = computed(() =>
  props.reservering.tickets.reduce((aantal, t) => aantal + +t.aantal, 0),
);

const betaald = computed(() =>
  props.reservering.tickets.reduce((totaal, t) => totaal + t.betaald, 0),
);

const aantalTekoop = computed(() =>
  props.reservering.tickets.reduce((aantal, t) => aantal + +t.aantalTekoop, 0),
);

const teBetalen = computed(() =>
  props.reservering.tickets.reduce((totaal, t) => totaal + t.tebetalen, 0),
);

const totaalBedrag = computed(() =>
  props.reservering.tickets.reduce((totaal, t) => totaal + t.totaal, 0),
);

const saldoTekst = computed(() => {
  if (!props.reservering.id || teBetalen.value === 0) return "bedrag";
  return teBetalen.value < 0 ? "te ontvangen" : "te betalen";
});

const staan = computed(() => (aantalTekoop.value === 1 ? "staat" : "staan"));

function kaarten(aantal: number) {
  return aantal === 1 ? "kaart" : "kaarten";
}

onMounted(() => {
  originalAantal.value = aantalKaarten.value;
  originalBedrag.value = teBetalen.value;
  originalTekoop.value = aantalTekoop.value;
});
</script>

<style lang="scss">
.overzicht {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 16px;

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
