<template>
  <v-radio-group v-model="uitvoeringId" class="uitvoeringen" :rules="rules" hide-details="auto">
    <div
      v-for="uitvoering in uitvoeringen"
      :key="uitvoering.id ?? undefined"
      class="uitvoering-tile"
      :class="classes(uitvoering)"
      @click="!single && uitvoering.verkoopbaar && (uitvoeringId = uitvoering.id)"
    >
      <v-radio
        v-if="!single"
        :value="uitvoering.id"
        :disabled="!uitvoering.verkoopbaar"
        :aria-label="`${formatDate(uitvoering.aanvang, 'EEEE d MMMM yyyy, HH:mm')} uur`"
        :aria-describedby="statusId(uitvoering)"
        class="uitvoering-tile__radio"
      />
      <div class="uitvoering-tile__date">
        <span class="uitvoering-tile__weekday">{{ formatDate(uitvoering.aanvang, "EEEEEE") }}</span>
        <span class="uitvoering-tile__day">{{ formatDate(uitvoering.aanvang, "d") }}</span>
        <span class="uitvoering-tile__month">{{ formatDate(uitvoering.aanvang, "MMM") }}</span>
      </div>
      <div class="uitvoering-tile__info">
        <div class="uitvoering-tile__time">
          {{ formatDate(uitvoering.aanvang, "HH:mm") }} uur
          <span v-if="uitvoering.extra_text" class="uitvoering-tile__extra">· {{ uitvoering.extra_text }}</span>
        </div>
        <uitvoering-status :id="statusId(uitvoering)" :uitvoering="uitvoering" class="uitvoering-tile__status" />
      </div>
    </div>
  </v-radio-group>
</template>

<script setup lang="ts">
import { useVModel } from "@vueuse/core";
import { Uitvoering } from "~/models";
import type { IVoorstelling, Voorstelling } from "~/models";

const props = defineProps<{
  voorstelling: Voorstelling;
  uitvoeringId: number | null;
}>();

const emit = defineEmits<{
  (event: "update:uitvoeringId", value: number): void;
}>();

const uitvoeringId = useVModel(props, "uitvoeringId", emit);

const uitvoeringen = ref<Uitvoering[]>([]);
const { get } = useAPI();

const rules = [required];

/** bij zoveel vrije plaatsen of minder: "bijna vol" */
const ALMOST_FULL = 10;

/** de status (vrije plaatsen, uitverkocht) beschrijft het keuzerondje voor een schermlezer */
const idPrefix = useId();
const statusId = (uitvoering: Uitvoering) => `${idPrefix}-status-${uitvoering.id}`;

/** bij één uitvoering valt er niets te kiezen: alleen tonen, zonder keuzerondje */
const single = computed(() => uitvoeringen.value.length === 1);

/** gekozen, niet meer te koop, of (bijna) vol: voor de vormgeving van de tegel */
function classes(uitvoering: Uitvoering) {
  return {
    "uitvoering-tile--single": single.value,
    "uitvoering-tile--active": uitvoering.id === uitvoeringId.value,
    "uitvoering-tile--disabled": !uitvoering.verkoopbaar,
    "uitvoering-tile--full": !uitvoering.vrije_plaatsen,
    "uitvoering-tile--few": uitvoering.vrije_plaatsen > 0 && uitvoering.vrije_plaatsen <= ALMOST_FULL,
  };
}

async function updateUitvoeringen() {
  const voorstelling = await get<IVoorstelling>(`/voorstelling/${props.voorstelling.id}`);
  uitvoeringen.value =
    voorstelling?.uitvoeringen?.map((u) => new Uitvoering(u) as Uitvoering) || [];
}

updateUitvoeringen();

// vrije plaatsen bijwerken zodra de server meldt dat een van deze uitvoeringen
// (of de voorstelling) gewijzigd is, en na een onderbreking van de verbinding
useServerChanges().listen({
  onChange(change) {
    const ownUitvoering =
      change.type === "uitvoering" && uitvoeringen.value.some((uitvoering) => uitvoering.id === change.id);
    const ownVoorstelling = change.type === "voorstelling" && change.id === props.voorstelling.id;
    if (ownUitvoering || ownVoorstelling) updateUitvoeringen();
  },
  onConnect(reconnected) {
    if (reconnected) updateUitvoeringen();
  },
});
</script>
<style lang="scss">
.uitvoeringen .v-selection-control-group {
  display: grid;
  gap: 10px;
}

.uitvoering-tile {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 14px 10px 6px;
  border: 1px solid var(--tt-border);
  border-radius: var(--tt-radius-small);
  cursor: pointer;
  transition:
    border-color 0.15s,
    background-color 0.15s;

  &:hover {
    border-color: rgba(var(--v-theme-primary), 0.5);
  }

  &--active {
    border-color: rgb(var(--v-theme-primary));
    background: var(--tt-tint);
    box-shadow: inset 0 0 0 1px rgb(var(--v-theme-primary));
  }

  // de enige uitvoering: informatie, geen keuze
  &--single,
  &--single:hover {
    cursor: default;
    padding-left: 14px;
    border-color: var(--tt-border);
    background: none;
    box-shadow: none;
  }

  &--disabled {
    cursor: default;
    opacity: 0.55;

    &:hover {
      border-color: var(--tt-border);
    }
  }
}

.uitvoering-tile__radio {
  flex: 0 0 auto;
}

/* datum als scheurkalenderblaadje */
.uitvoering-tile__date {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 52px;
  padding: 4px 0;
  border-radius: 8px;
  background: rgba(var(--v-theme-primary), 0.12);
  color: rgb(var(--v-theme-primary));
  line-height: 1.1;
}

.uitvoering-tile__weekday,
.uitvoering-tile__month {
  font-size: 0.7rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.uitvoering-tile__day {
  font-size: 1.4rem;
  font-weight: 700;
}

.uitvoering-tile__date {
  flex: 0 0 auto;
  align-self: flex-start;
}

/* de status kan lang zijn (wachtlijst, te koop, gesloten): mag over meer regels */
.uitvoering-tile__info {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

.uitvoering-tile__time {
  font-weight: 600;
}

.uitvoering-tile__extra {
  font-weight: 400;
  opacity: 0.8;
}

.uitvoering-tile__status {
  display: block;
  margin-top: 2px;
  font-size: 0.875rem;
  line-height: 1.4;
  opacity: 0.8;
}

.uitvoering-tile--few .uitvoering-tile__status {
  color: rgb(var(--v-theme-warning));
  opacity: 1;
}

.uitvoering-tile--full .uitvoering-tile__status {
  color: rgb(var(--v-theme-error));
  opacity: 1;
}
</style>
