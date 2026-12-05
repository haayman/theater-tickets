<template>
  <!--
    klikken op de hele kaart opent de voorstelling (gemak met de muis); met het
    toetsenbord en een schermlezer is dat de knop "Kaarten bestellen". De kaart
    zelf is geen link: er staan links en knoppen in.
  -->
  <article class="voorstelling tt-panel" @click="emit('open')">
    <div class="voorstelling__poster">
      <img
        v-if="voorstelling.poster"
        :src="voorstelling.poster"
        :alt="`poster ${voorstelling.title}`"
      >
      <v-icon v-else icon="mdi-drama-masks" size="48" class="voorstelling__placeholder" />
    </div>

    <div class="voorstelling__body">
      <h2 class="voorstelling__title">{{ voorstelling.title }}</h2>
      <p v-if="dates" class="voorstelling__meta">
        <v-icon size="small">mdi-calendar-blank-outline</v-icon>
        {{ dates }}
      </p>
      <!-- eslint-disable vue/no-v-html -- SanitizedHTML -->
      <div v-if="voorstelling.locatie" class="voorstelling__meta locatie">
        <v-icon size="small">mdi-map-marker-outline</v-icon>
        <span v-html="voorstelling.locatieHtml" />
      </div>
      <ExpandableText
        v-if="voorstelling.description"
        :html="voorstelling.descriptionHtml"
        collapsed-height="4.5em"
        class="voorstelling__description description"
      />
      <!-- eslint-enable vue/no-v-html -->

      <div class="voorstelling__footer">
        <UitvoeringStatus
          class="voorstelling__status"
          :uitvoering="{ vrije_plaatsen, wachtlijst, te_koop, verkoopbaar }"
        />
        <v-btn
          color="primary"
          variant="flat"
          block
          class="mt-3"
          :aria-label="`Kaarten bestellen voor ${voorstelling.title}`"
          @click.stop="emit('open')"
        >
          Kaarten bestellen
        </v-btn>
      </div>
    </div>
  </article>
</template>
<script setup lang="ts">
import type { Voorstelling } from "~/models";

const props = defineProps<{
  voorstelling: Voorstelling;
}>();

const emit = defineEmits<{
  (event: "open"): void;
}>();

/** de speeldagen, bv. "21, 22 en 30 december 2026" */
const dates = computed(() =>
  formatDateList(props.voorstelling.uitvoeringen.map((uitvoering) => uitvoering.aanvang)),
);

const uitvoeringen = computed(() => props.voorstelling.uitvoeringen);

// beschikbaarheid over alle uitvoeringen samen
const vrije_plaatsen = computed(() =>
  uitvoeringen.value.reduce((total: number, uitvoering) => total + uitvoering.vrije_plaatsen, 0),
);
const wachtlijst = computed(() =>
  uitvoeringen.value.reduce((total: number, uitvoering) => total + uitvoering.wachtlijst, 0),
);
const te_koop = computed(() =>
  uitvoeringen.value.reduce((total: number, uitvoering) => total + uitvoering.te_koop, 0),
);
const verkoopbaar = computed(() => uitvoeringen.value.some((uitvoering) => uitvoering.verkoopbaar));
</script>
<style lang="scss">
.voorstelling {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  cursor: pointer;
  transition:
    transform 0.15s,
    box-shadow 0.15s;

  &:hover,
  &:focus-visible {
    transform: translateY(-2px);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.12);
    outline: none;
  }
}

.voorstelling__poster {
  aspect-ratio: 3 / 4;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--tt-tint);

  // de hele poster tonen: afsnijden zou tekst op de poster wegvallen
  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
}

.voorstelling__placeholder {
  color: rgb(var(--v-theme-primary));
  opacity: 0.5;
}

.voorstelling__body {
  display: flex;
  flex-direction: column;
  flex: 1;
  padding: 18px 20px 20px;
}

.voorstelling__title {
  font-size: 1.25rem;
  font-weight: 700;
  margin: 0 0 8px;
}

.voorstelling__meta {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 0.9rem;
  /* gedempt via de kleur, niet met opacity: een link (locatie) houdt zijn eigen, leesbare kleur */
  color: rgba(var(--v-theme-on-surface), 0.8);
  margin: 0 0 4px;

  .v-icon {
    margin-top: 2px;
  }

  // alleen de eerste regel van de locatie
  span {
    display: -webkit-box;
    -webkit-line-clamp: 1;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
}

/* een voorproefje: drie regels (4.5em), uit te klappen */
.voorstelling__description {
  font-size: 0.9rem;
  line-height: 1.5;
  margin-top: 8px;
  opacity: 0.85;

  // opmaak uit de beschrijving niet groter dan de rest
  :is(h1, h2, h3, h4, p, ul, ol) {
    font-size: inherit;
    margin: 0 0 0.4em;
  }

  .expandable__toggle {
    font-size: 0.85rem;
  }
}

.voorstelling__footer {
  margin-top: auto;
  padding-top: 14px;
}

.voorstelling__status {
  font-size: 0.85rem;
  opacity: 0.75;
}

/* mobiel: kleine poster links, informatie ernaast */
@media (max-width: 600px) {
  .voorstelling {
    flex-direction: row;
    align-items: flex-start;
    padding: 14px;
    gap: 14px;
  }

  .voorstelling__poster {
    flex: 0 0 96px;
    border-radius: var(--tt-radius-small);
    overflow: hidden;
  }

  .voorstelling__body {
    padding: 0;
    min-width: 0;
  }

  .voorstelling__title {
    font-size: 1.1rem;
  }

}
</style>
