<template>
  <div>
    <v-alert v-if="error" type="error" class="ma-3">{{ error }}</v-alert>
    <iframe v-else-if="url" :src="url" class="queues" title="Queues" />
    <v-progress-linear v-else indeterminate />
  </div>
</template>

<script setup lang="ts">
/**
 * Overzicht van de achtergrondtaken (bull-board van de API). Eerst een sessie
 * ophalen: die zet een cookie waarmee de iframe /api/queues mag laden.
 */
definePageMeta({
  middleware: "admin",
});

const { post } = useAPI();
const url = ref<string>();
const error = ref("");

onMounted(async () => {
  try {
    const sessie = await post<{ url: string }>("/auth/queues", {});
    url.value = sessie.url;
  } catch (e) {
    error.value = (e as Error).message || "Het queue-overzicht kon niet worden geopend";
  }
});
</script>

<style scoped>
.queues {
  display: block;
  width: 100%;
  height: calc(100vh - 64px);
  border: 0;
}
</style>
