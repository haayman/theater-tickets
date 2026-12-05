<template>
  <section class="qr tt-panel">
    <h2 class="tt-section-title">Toegangsbewijs</h2>
    <img :src="url" :alt="`QR-code van de reservering van ${reservering.naam}`" class="qr__image" >
    <p class="qr__hint">Laat deze code zien bij de ingang, op je telefoon of geprint.</p>
  </section>
</template>

<script setup lang="ts">
import type { Reservering } from "~/models";

const { reservering } = defineProps<{
  reservering: Reservering;
}>();

const url = computed(() => `/api/reservering/${reservering.id}/qr`);
</script>

<style lang="scss">
.qr {
  padding: 20px 24px;
  text-align: center;

  .tt-section-title {
    text-align: left;
  }
}

/* een qr-code moet zwart op wit blijven, ook bij een donker thema */
.qr__image {
  display: block;
  width: 100%;
  max-width: 200px;
  margin: 0 auto;
  padding: 8px;
  background: #fff;
  border-radius: var(--tt-radius-small);
  image-rendering: pixelated;
}

.qr__hint {
  margin: 12px 0 0;
  font-size: 0.85rem;
  opacity: 0.7;
}
</style>
