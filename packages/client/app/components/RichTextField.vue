<template>
  <!-- een veld in de editor: de afbeelding zelf, of het blokje {Label} -->
  <NodeViewWrapper as="span" class="rich-text-field" :class="{ 'rich-text-field--selected': selected }">
    <img
      v-if="field?.image"
      :src="field.image"
      :alt="field.label"
      class="rich-text-field__image"
      :class="[`rich-text-field__image--${node.attrs.align ?? 'full'}`, `rich-text-field__image--${node.attrs.size ?? 'medium'}`]"
      data-drag-handle
    >
    <span
      v-else
      data-drag-handle
      class="rich-text-field__chip"
      :class="{ 'rich-text-field__chip--problem': field?.error }"
      :title="field?.error"
      >{{ node.attrs.label }}</span
    >
  </NodeViewWrapper>
</template>

<script setup lang="ts">
import { NodeViewWrapper, nodeViewProps } from "@tiptap/vue-3";
import { EDITOR_FIELDS } from "~/types/EditorField";

const props = defineProps(nodeViewProps);

const fields = inject(EDITOR_FIELDS, ref([]));
const field = computed(() => fields.value.find((candidate) => candidate.key === props.node.attrs.key));
</script>
