<template>
  <div class="voorstelling-grid">
    <VoorstellingSummary
      v-for="voorstelling in voorstellingen"
      :key="voorstelling.id ?? undefined"
      :voorstelling="voorstelling"
      @open="toVoorstelling(voorstelling.id)"
    />
  </div>
</template>
<script setup lang="ts">
import type { Voorstelling } from "~/models";

const router = useRouter();

defineProps<{
  voorstellingen: Voorstelling[];
}>();

function toVoorstelling(id: number | null) {
  router.push({ name: "voorstelling-id", params: { id } });
}
</script>
<style lang="scss">
.voorstelling-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 24px;
}
</style>
