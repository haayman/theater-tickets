<template>
  <div class="uitvoering-blocks">
    <nuxt-link v-slot="{ navigate }" :to="{ name: 'beheer-reserveringen' }" custom>
      <button type="button" class="uitvoering-block" :class="classes(null)" @click="navigate">
        <span class="uitvoering-block__name">
          <span class="uitvoering-block__title">Alle voorstellingen</span>
        </span>
        <span />
        <span class="uitvoering-block__counts">
          <span v-for="count in counts(totaal)" :key="count.text" class="uitvoering-block__count" :class="count.class">
            {{ count.text }}
          </span>
        </span>
      </button>
    </nuxt-link>

    <nuxt-link
      v-for="uitvoering in uitvoeringen"
      :key="uitvoering.id ?? undefined"
      v-slot="{ navigate }"
      :to="{ name: 'beheer-reserveringen', query: { uitvoering_id: uitvoering.id } }"
      custom
    >
      <button type="button" class="uitvoering-block" :class="classes(uitvoering.id)" @click="navigate">
        <span class="uitvoering-block__name">
          <span v-if="uitvoering.voorstelling?.title" class="uitvoering-block__title">
            {{ uitvoering.voorstelling.title }}
          </span>
          <span class="uitvoering-block__date">
            {{ formatDate(uitvoering.aanvang, "EEEE d MMMM · HH:mm") }}
            <template v-if="uitvoering.extra_text">· {{ uitvoering.extra_text }}</template>
          </span>
        </span>
        <!-- bezetting: gereserveerd van het aantal plaatsen -->
        <span class="uitvoering-block__bar">
          <span :style="{ width: `${bezetting(uitvoering)}%` }" />
        </span>
        <span class="uitvoering-block__counts">
          <span v-for="count in counts(uitvoering)" :key="count.text" class="uitvoering-block__count" :class="count.class">
            {{ count.text }}
          </span>
        </span>
      </button>
    </nuxt-link>
  </div>
</template>

<script setup lang="ts">
import type { Uitvoering } from "~/models";

const props = defineProps<{
  uitvoeringen: Uitvoering[];
  uitvoeringId?: number | null;
}>();

type Counts = Pick<Uitvoering, "gereserveerd" | "vrije_plaatsen" | "wachtlijst" | "te_koop">;

/** de aantallen van alle uitvoeringen samen */
const totaal = computed<Counts>(() => {
  const sum = (key: keyof Counts) =>
    props.uitvoeringen.reduce((total, uitvoering) => total + (uitvoering[key] || 0), 0);
  return {
    gereserveerd: sum("gereserveerd"),
    vrije_plaatsen: sum("vrije_plaatsen"),
    wachtlijst: sum("wachtlijst"),
    te_koop: sum("te_koop"),
  };
});

/**
 * De aantallen als losse onderdelen, bv. "5 gereserveerd", "Uitverkocht",
 * "2 op wachtlijst"; wachtlijst en te koop alleen als die er zijn.
 */
function counts(uitvoering: Counts) {
  const parts: { text: string; class?: string }[] = [{ text: `${uitvoering.gereserveerd} gereserveerd` }];
  if (uitvoering.vrije_plaatsen) {
    parts.push({ text: `${uitvoering.vrije_plaatsen} vrij` });
  } else {
    parts.push({ text: "Uitverkocht", class: "uitvoering-block__count--sold-out" });
  }
  if (uitvoering.wachtlijst) {
    parts.push({ text: `${uitvoering.wachtlijst} op wachtlijst`, class: "uitvoering-block__count--wachtlijst" });
  }
  if (uitvoering.te_koop) parts.push({ text: `${uitvoering.te_koop} te koop` });
  return parts;
}

/** percentage gereserveerde plaatsen (0–100) */
function bezetting(uitvoering: Uitvoering) {
  if (!uitvoering.aantal_plaatsen) return 0;
  return Math.min(100, Math.round((uitvoering.gereserveerd / uitvoering.aantal_plaatsen) * 100));
}

/** de gekozen uitvoering (null: alle) valt op; bij afdrukken alleen die */
function classes(uitvoeringId: number | null) {
  const active = (props.uitvoeringId ?? null) === uitvoeringId;
  return { "uitvoering-block--active": active, noprint: !active };
}
</script>

<style lang="scss" scoped>
/* onder elkaar, als rijen in één vlak */
/* één raster voor alle rijen: de kolommen zijn in elke rij even breed */
.uitvoering-blocks {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 140px minmax(0, max-content);
  margin-bottom: 24px;
  background: rgb(var(--v-theme-surface));
  border: 1px solid var(--tt-border);
  border-radius: var(--tt-radius);
  overflow: hidden;
}

/* voorstelling en datum | bezetting | aantallen */
.uitvoering-block {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: subgrid;
  align-items: center;
  gap: 16px;
  padding: 12px 20px;
  text-align: left;
  color: inherit;
  font: inherit;
  background: none;
  border: none;
  border-left: 3px solid transparent;
  cursor: pointer;

  & + & {
    border-top: 1px solid var(--tt-border);
  }

  &:hover {
    background: var(--tt-tint);
  }

  &--active {
    border-left-color: rgb(var(--v-theme-primary));
    background: var(--tt-tint);
  }
}

.uitvoering-block__name {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 10px;
}

.uitvoering-block__title {
  font-weight: 600;
}

.uitvoering-block__date {
  font-size: 0.9rem;
  opacity: 0.85;
}

.uitvoering-block__bar {
  display: block;
  height: 6px;
  border-radius: 3px;
  background: var(--tt-border);
  overflow: hidden;

  span {
    display: block;
    height: 100%;
    background: rgb(var(--v-theme-primary));
  }
}

/* onderdelen met een punt ertussen; bij te weinig ruimte breekt een hele regel af */
.uitvoering-block__counts {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0 6px;
  font-size: 0.85rem;
  color: rgba(var(--v-theme-on-surface), 0.75);
}

.uitvoering-block__count {
  white-space: nowrap;

  & + &::before {
    content: "·";
    margin-right: 6px;
  }

  &--sold-out {
    font-weight: 600;
    color: rgb(var(--v-theme-on-surface));
  }

  &--wachtlijst {
    font-weight: 600;
    color: rgb(var(--v-theme-primary));
  }
}

/* mobiel: aantallen onder de naam, balk eronder */
@media (max-width: 700px) {
  .uitvoering-blocks {
    grid-template-columns: minmax(0, 1fr);
  }

  .uitvoering-block {
    gap: 6px;
  }

  .uitvoering-block__counts {
    justify-content: flex-start;
  }

  /* de lege balkkolom van "Alle voorstellingen" */
  .uitvoering-block > span:empty {
    display: none;
  }
}

/* afdrukken: alleen de gekozen uitvoering (de rest is .noprint), als kop zonder balk */
@media print {
  .uitvoering-blocks {
    border: none;
    margin-bottom: 12px;
  }

  .uitvoering-block {
    padding: 0;
    border: none !important;
    font-size: 1.1rem;
  }

  .uitvoering-block__count--wachtlijst {
    color: inherit;
  }

  .uitvoering-block__bar {
    visibility: hidden;
  }
}
</style>
