<template>
  <div class="ticket-number">
    <v-btn
      icon="mdi-minus"
      :disabled="value <= 0"
      size="small"
      variant="outlined"
      class="decrement"
      aria-label="minder"
      @click="decrement"
    />
    <span class="value">{{ value }}</span>
    <v-btn
      icon="mdi-plus"
      :disabled="value >= max"
      size="small"
      color="primary"
      variant="flat"
      class="increment"
      aria-label="meer"
      @click="increment"
    />
  </div>
</template>
<script setup lang="ts">
import { useVModel } from "@vueuse/core";

const props = defineProps<{
  modelValue: number;
  max: number;
}>();
const emit = defineEmits<{
  (e: "update:modelValue", value: number): void;
}>();

const value = useVModel(props, "modelValue", emit);

function increment() {
  value.value++;
}

function decrement() {
  value.value--;
}
</script>

<style lang="scss">
.ticket-number {
  display: flex;
  align-items: center;
  gap: 8px;

  .value {
    min-width: 2ch;
    text-align: center;
    font-size: 1.1rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
}
</style>
