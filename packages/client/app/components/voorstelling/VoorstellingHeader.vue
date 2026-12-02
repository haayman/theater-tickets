<template>
  <article class="voorstelling-info">
    <header class="voorstelling-info__header">
      <img
        v-if="voorstelling.poster"
        :src="voorstelling.poster"
        :alt="`poster ${voorstelling.title}`"
        class="voorstelling-info__poster"
      >
      <div class="voorstelling-info__titles">
        <h1 class="voorstelling-info__title">{{ voorstelling.title }}</h1>
        <p v-if="dates" class="voorstelling-info__meta">
          <v-icon size="small">mdi-calendar-blank-outline</v-icon>
          {{ dates }}
        </p>
      </div>
    </header>

    <section v-if="voorstelling.description" class="voorstelling-info__section">
      <!-- eslint-disable vue/no-v-html -- SanitizedHTML -->
      <div
        class="voorstelling-info__description"
        :class="{ 'voorstelling-info__description--collapsed': collapsible && !expanded }"
        v-html="voorstelling.descriptionHtml"
      />
      <!-- eslint-enable vue/no-v-html -->
      <v-btn
        v-if="collapsible"
        variant="text"
        density="comfortable"
        class="voorstelling-info__toggle"
        :append-icon="expanded ? 'mdi-chevron-up' : 'mdi-chevron-down'"
        @click="expanded = !expanded"
      >
        {{ expanded ? "Minder tonen" : "Lees meer" }}
      </v-btn>
    </section>

    <div v-if="voorstelling.locatie || voorstelling.opmerkingen" class="voorstelling-info__practical">
      <section v-if="voorstelling.locatie" class="voorstelling-info__fact">
        <h3 class="tt-section-title">
          <v-icon size="small">mdi-map-marker-outline</v-icon>
          Locatie
        </h3>
        <!-- eslint-disable-next-line vue/no-v-html -- SanitizedHTML -->
        <p v-html="voorstelling.locatieHtml" />
      </section>

      <section v-if="voorstelling.opmerkingen" class="voorstelling-info__fact">
        <h3 class="tt-section-title">
          <v-icon size="small">mdi-information-outline</v-icon>
          Opmerkingen
        </h3>
        <!-- eslint-disable-next-line vue/no-v-html -- SanitizedHTML -->
        <p v-html="voorstelling.opmerkingenHtml" />
      </section>
    </div>

    <v-btn
      v-if="voorstelling.url"
      :href="voorstelling.url"
      target="_blank"
      variant="tonal"
      color="primary"
      append-icon="mdi-open-in-new"
      class="mt-6"
    >
      Meer informatie
    </v-btn>
  </article>
</template>

<script setup lang="ts">
import type { Voorstelling } from "~/models";

const props = defineProps<{
  voorstelling: Voorstelling;
}>();

/** ingeklapt tonen boven deze lengte (tekens zonder opmaak) */
const COLLAPSE_LENGTH = 500;

const expanded = ref(false);

const collapsible = computed(
  () => (props.voorstelling.description || "").replace(/<[^>]*>/g, "").length > COLLAPSE_LENGTH,
);

/** de speeldagen, bv. "21, 22 en 30 december 2026" */
const dates = computed(() =>
  formatDateList(props.voorstelling.uitvoeringen.map((uitvoering) => uitvoering.aanvang)),
);
</script>

<style lang="scss" scoped>
.voorstelling-info__header {
  display: flex;
  gap: 24px;
  align-items: flex-end;
  margin-bottom: 24px;
}

.voorstelling-info__poster {
  width: 180px;
  flex-shrink: 0;
  border-radius: var(--tt-radius-small);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.18);
}

.voorstelling-info__title {
  font-size: clamp(1.9rem, 4vw, 2.8rem);
  font-weight: 700;
  margin: 0 0 8px;
}

.voorstelling-info__meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 1.05rem;
  opacity: 0.8;
  margin: 0;
}

.voorstelling-info__section {
  margin-bottom: 24px;
}

.voorstelling-info__description {
  white-space: pre-wrap;
  font-size: 1rem;
  line-height: 1.7;
  max-width: 68ch;

  // ingeklapt: de eerste regels, onderaan vervaagd
  &--collapsed {
    max-height: 11em;
    overflow: hidden;
    mask-image: linear-gradient(to bottom, black 60%, transparent);
  }
}

.voorstelling-info__toggle {
  margin-left: -12px;
  margin-top: 4px;
}

// auto-fill: één vak (alleen locatie of alleen opmerkingen) blijft half zo breed
.voorstelling-info__practical {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 16px;
}

.voorstelling-info__fact {
  padding: 16px 20px;
  border-radius: var(--tt-radius-small);
  background: var(--tt-tint);

  .tt-section-title {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 6px;
  }

  p {
    margin: 0;
    white-space: pre-wrap;
  }
}

@media (max-width: 600px) {
  .voorstelling-info__header {
    align-items: flex-start;
    gap: 16px;
  }

  .voorstelling-info__poster {
    width: 110px;
  }
}
</style>
