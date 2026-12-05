<template>
  <div class="uitvoering-edit">
    <v-date-input
      v-model="datum"
      label="Datum"
      :hint="aanvangText"
      persistent-hint
      prepend-icon=""
      prepend-inner-icon="mdi-calendar-blank-outline"
      hide-actions
    />
    <TimeField v-model="uitvoering.aanvang" label="Aanvang" />
    <TimeField v-model="uitvoering.deur_open" label="Deur open" />
    <v-text-field v-model.number="uitvoering.aantal_plaatsen" type="number" min="0" label="Plaatsen" />
    <v-text-field v-model="uitvoering.extra_text" label="Extra tekst" placeholder="bv. première" />

    <v-tooltip v-if="deletable" text="Uitvoering verwijderen" location="top">
      <template #activator="{ props: tooltipProps }">
        <v-btn
          v-bind="tooltipProps"
          icon="mdi-delete-outline"
          variant="text"
          size="small"
          aria-label="Uitvoering verwijderen"
          @click.prevent="remove"
        />
      </template>
    </v-tooltip>
    <v-btn
      v-else
      variant="tonal"
      color="primary"
      prepend-icon="mdi-plus"
      aria-label="Uitvoering toevoegen"
      @click.prevent="save"
    >
      Toevoegen
    </v-btn>
  </div>
</template>

<script setup lang="ts">
import { useVModel } from "@vueuse/core";
import { getDate, getMonth, getYear, setDate, setMonth, setYear, subMinutes } from "date-fns";
import type { Uitvoering } from "~/models/Uitvoering";

const props = defineProps<{
  uitvoering: Uitvoering;
  deletable: boolean;
}>();

const emit = defineEmits<{
  (event: "save" | "delete", value: Uitvoering): void;
}>();

const uitvoering = useVModel(props, "uitvoering", emit);
watch(
  () => uitvoering.value.aanvang,
  (aanvang) => (uitvoering.value.deur_open = subMinutes(aanvang, 30)),
);

/** dezelfde dag als `day`, met de tijd van `time` */
function onDay(time: Date, day: Date) {
  return setDate(setMonth(setYear(time, getYear(day)), getMonth(day)), getDate(day));
}

/** de speeldag: de aanvang verhuist mee met dezelfde tijd (en de deur dus ook, zie hierboven) */
const datum = computed({
  get: () => uitvoering.value.aanvang,
  set: (day: Date | null) => {
    if (day) uitvoering.value.aanvang = onDay(uitvoering.value.aanvang, day);
  },
});

/** de speeldag voluit, om vergissingen te zien: "zaterdag 4 december 2027" */
const aanvangText = computed(() => formatDate(uitvoering.value.aanvang, "EEEE d MMMM yyyy"));

function save() {
  emit("save", uitvoering.value);
}

function remove() {
  emit("delete", props.uitvoering);
}
</script>

<style lang="scss">
/* datum | aanvang | deur open | plaatsen | extra tekst | knop */
.uitvoering-edit {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) 100px 100px 100px minmax(0, 1fr) 120px;
  align-items: start;
  gap: 0 16px;

  > .v-btn {
    margin-top: 8px;
    justify-self: start;
  }
}

@media (max-width: 800px) {
  .uitvoering-edit {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);

    // de aanvang (met de datum voluit eronder) over de hele breedte
    > :first-child {
      grid-column: 1 / -1;
    }

    & + &:not(.edit-rows__new) {
      border-top: 1px solid var(--tt-border);
      padding-top: 12px;
    }
  }
}
</style>
