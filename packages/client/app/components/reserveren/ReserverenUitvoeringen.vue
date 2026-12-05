<template>
  <div class="reserveren-uitvoeringen">
    <p v-if="isAuthenticated" class="font-weight-bold mb-2">{{ voorstelling.title }}</p>

    <div v-if="displayErrors.uitvoering" class="text-error mb-2">
      {{ displayErrors.uitvoering }}
    </div>

    <uitvoeringen
      v-if="voorstelling"
      v-model:uitvoering-id="reservering.uitvoering_id"
      :voorstelling="voorstelling"
    />
  </div>
</template>
<script setup lang="ts">
import { useVModel } from "@vueuse/core";
import type { Reservering, Voorstelling } from "~/models";

const { isAuthenticated } = useAuth();
const props = defineProps<{
  reservering: Reservering;
  voorstelling: Voorstelling;
  displayErrors: any;
}>();

const emit = defineEmits<{
  (e: "update:reservering", reservering: Reservering): void;
}>();

const reservering = useVModel(props, "reservering", emit);
</script>
