<template>
  <section class="reservering-logs tt-panel">
    <h2 class="tt-section-title">Voortgang</h2>

    <div v-for="log in sortedLogs" :key="log.id" class="reservering-logs__row">
      <span class="reservering-logs__time">{{ formatDate(log.created_at, "d MMM yyyy HH:mm") }}</span>
      <span class="reservering-logs__message">{{ log.text }}</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { Log } from "~/models";

const { logs } = defineProps<{
  logs: Log[];
}>();

/** nieuwste eerst */
const sortedLogs = computed(() => [...logs].sort((first, second) => second.id - first.id));
</script>

<style lang="scss">
.reservering-logs {
  padding: 20px 24px 12px;
  margin-bottom: 16px;
}

.reservering-logs__row {
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr);
  gap: 2px 16px;
  padding: 8px 0;
  border-top: 1px solid var(--tt-border);
}

.reservering-logs__time {
  font-variant-numeric: tabular-nums;
  opacity: 0.7;
}

.reservering-logs__message {
  overflow-wrap: anywhere;
}

@media (max-width: 500px) {
  .reservering-logs__row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
