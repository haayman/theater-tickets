<template>
  <div class="prijs">
    <div class="description">{{ prijs.description }}</div>
    <div class="prijs lighten-4">{{ formatMoney(prijs.prijs) }}</div>
  </div>
</template>
<script setup lang="ts">
import type { Prijs } from "~/models";

defineProps<{
  prijs: Prijs;
}>();
</script>

<style lang="scss">
.prijs {
  .description {
    font-weight: 600;
  }

  .prijs {
    font-size: 0.875rem;
    opacity: 0.7;
  }
}
</style>
