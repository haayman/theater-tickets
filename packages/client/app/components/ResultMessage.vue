<template>
  <section class="result-message tt-panel" :class="`result-message--${tone}`" role="status">
    <v-icon :icon="icon || ICONS[tone]" class="result-message__icon" size="32" />
    <div class="result-message__body">
      <h1 class="result-message__title">{{ title }}</h1>
      <div class="result-message__text"><slot /></div>
      <div v-if="$slots.actions" class="result-message__actions"><slot name="actions" /></div>
    </div>
  </section>
</template>

<script setup lang="ts">
/** uitkomst van een stap voor een bezoeker: bestelling geslaagd, betaling mislukt, … */
type Tone = "success" | "info" | "warning" | "error";

const { tone = "success", icon = "" } = defineProps<{
  title: string;
  tone?: Tone;
  /** ander icoon dan het standaardicoon bij de toon */
  icon?: string;
}>();

const ICONS: Record<Tone, string> = {
  success: "mdi-check-circle-outline",
  info: "mdi-information-outline",
  warning: "mdi-alert-outline",
  error: "mdi-alert-circle-outline",
};
</script>

<style lang="scss">
.result-message {
  --result-color: var(--v-theme-success);
  display: flex;
  gap: 16px;
  padding: 20px 24px;
  margin-bottom: 24px;
  border-left: 4px solid rgb(var(--result-color));

  &--info {
    --result-color: var(--v-theme-info);
  }

  &--warning {
    --result-color: var(--v-theme-warning);
  }

  &--error {
    --result-color: var(--v-theme-error);
  }
}

.result-message__icon {
  flex: none;
  color: rgb(var(--result-color));
}

.result-message__body {
  min-width: 0;
}

.result-message__title {
  font-size: 1.3rem;
  font-weight: 700;
  margin: 2px 0 6px;
}

.result-message__text p {
  margin: 0 0 6px;
}

.result-message__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin-top: 14px;
}
</style>
