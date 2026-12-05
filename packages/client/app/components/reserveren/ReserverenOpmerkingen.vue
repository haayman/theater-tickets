<template>
  <div class="reserveren-opmerkingen">
    <v-textarea
      v-model="reservering.opmerking_gebruiker"
      label="Opmerking (optioneel)"
      rows="2"
      auto-grow
      hide-details="auto"
    />

    <v-textarea
      v-if="user"
      v-model="reservering.opmerking"
      label="Reactie"
      rows="2"
      auto-grow
      hide-details="auto"
      class="mt-4"
    />
  </div>
</template>
<script setup lang="ts">
import { useVModel } from "@vueuse/core";
import type { Reservering } from "~/models";

const props = defineProps<{
  reservering: Reservering;
}>();

const emit = defineEmits<{
  (e: "update:reservering", reservering: Reservering): void;
}>();

const reservering = useVModel(props, "reservering", emit);

const { user } = useAuth();
</script>
