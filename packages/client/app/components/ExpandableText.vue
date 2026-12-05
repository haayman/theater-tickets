<template>
  <div class="expandable">
    <!-- eslint-disable vue/no-v-html -- SanitizedHTML -->
    <div
      ref="content"
      class="expandable__content"
      :class="{ 'expandable__content--collapsed': overflowing && !expanded }"
      :style="{ maxHeight }"
      @transitionend="onTransitionEnd"
      v-html="html"
    />
    <!-- eslint-enable vue/no-v-html -->
    <v-btn
      v-if="overflowing || expanded"
      variant="text"
      density="comfortable"
      class="expandable__toggle"
      :append-icon="expanded ? 'mdi-chevron-up' : 'mdi-chevron-down'"
      :aria-expanded="expanded"
      @click.stop="toggle"
    >
      {{ expanded ? "Minder tonen" : "Lees meer" }}
    </v-btn>
  </div>
</template>

<script setup lang="ts">
import { useResizeObserver } from "@vueuse/core";
import type { SanitizedHTML } from "~/types/SanitizedHTML";

/**
 * Opgeschoonde HTML die ingeklapt begint als hij niet past: alleen dan komt er
 * een knop "Lees meer". Uit- en inklappen gaat met een animatie van de hoogte.
 */
const props = defineProps<{
  html: SanitizedHTML;
  /** hoogte in ingeklapte toestand, bv. "11em" */
  collapsedHeight: string;
}>();

const content = ref<HTMLElement>();
const expanded = ref(false);
const overflowing = ref(false);
const maxHeight = ref(props.collapsedHeight);

/** past de tekst niet in de ingeklapte hoogte? */
function measure() {
  if (!content.value || expanded.value) return;
  overflowing.value = content.value.scrollHeight > content.value.clientHeight + 1;
}

onMounted(measure);
useResizeObserver(content, measure);
watch(
  () => props.html,
  () => nextTick(measure),
);

/**
 * max-height kan niet animeren van of naar "none": daarom eerst naar de echte
 * hoogte van de tekst, en na het uitklappen pas naar "none" (zodat de tekst
 * mee kan groeien als het scherm smaller wordt).
 */
function toggle() {
  const element = content.value;
  if (!element) return;
  if (!expanded.value) {
    expanded.value = true;
    maxHeight.value = `${element.scrollHeight}px`;
    return;
  }
  // inklappen: eerst de huidige hoogte vastzetten, een beeld later krimpen
  maxHeight.value = `${element.scrollHeight}px`;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      expanded.value = false;
      maxHeight.value = props.collapsedHeight;
    }),
  );
}

function onTransitionEnd(event: TransitionEvent) {
  if (event.propertyName === "max-height" && expanded.value) maxHeight.value = "none";
}
</script>

<style lang="scss">
.expandable__content {
  overflow: hidden;
  transition: max-height 0.35s ease;

  // ingeklapt: onderaan vervaagd
  &--collapsed {
    mask-image: linear-gradient(to bottom, black 55%, transparent);
  }
}

.expandable__toggle {
  margin-left: -12px;
  margin-top: 4px;
}

@media (prefers-reduced-motion: reduce) {
  .expandable__content {
    transition: none;
  }
}
</style>
