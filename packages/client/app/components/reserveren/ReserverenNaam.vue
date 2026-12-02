<template>
  <div class="reserveren-naam">
    <v-text-field
      v-model="reservering.naam"
      label="Naam"
      autocomplete="name"
      :rules="rules.naam"
      validate-on-blur
      required
    />

    <v-text-field
      v-model="reservering.email"
      label="E-mail"
      type="email"
      autocomplete="email"
      :rules="rules.email"
      validate-on-blur
      required
    />
  </div>
</template>
<script setup lang="ts">
import { useVModel } from "@vueuse/core";
import type { Reservering } from "~/models";
import type { Rule } from "~/types/rule";

const props = defineProps<{
  reservering: Reservering;
  rules: { naam: Rule[]; email: Rule[] };
  displayErrors: any;
}>();

const emit = defineEmits<{
  (e: "update:reservering", reservering: Reservering): void;
}>();

const reservering = useVModel(props, "reservering", emit);
</script>
