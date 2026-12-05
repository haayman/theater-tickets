<template>
  <v-text-field
    :model-value="text"
    :label="label"
    :rules="[validTime]"
    placeholder="20:00"
    inputmode="numeric"
    maxlength="5"
    @update:model-value="input"
    @blur="tidy"
  />
</template>

<script setup lang="ts">
import { format, setHours, setMinutes } from "date-fns";

/**
 * Een tijd in 24-uursnotatie ("20:00", ook "20.00"), los van de taal van de
 * browser. Past alleen de tijd van de datum aan; tijdens het typen pas bij een
 * geldige tijd, zodat het veld niet terugspringt.
 */
const model = defineModel<Date>({ required: true });
const { label } = defineProps<{ label: string }>();

const TIME = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/;

const text = ref(format(model.value, "HH:mm"));

// van buiten veranderd (bv. de aanvang verschoven): de tekst bijwerken
watch(model, (value) => {
  if (parse(text.value) !== format(value, "HH:mm")) text.value = format(value, "HH:mm");
});

/** "9.30" → "09:30"; null als het geen tijd is */
function parse(value: string) {
  const match = value.trim().match(TIME);
  return match ? `${match[1]!.padStart(2, "0")}:${match[2]}` : null;
}

function validTime(value: string) {
  return !!parse(value ?? "") || "Een tijd, bv. 20:00";
}

/** na het typen netjes tonen: "9.30" → "09:30" */
function tidy() {
  const time = parse(text.value);
  if (time) text.value = time;
}

function input(value: string) {
  text.value = value;
  const time = parse(value);
  if (!time) return;
  const [hours, minutes] = time.split(":").map(Number);
  model.value = setMinutes(setHours(model.value, hours!), minutes!);
}
</script>
