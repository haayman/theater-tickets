<template>
  <div>
    <PageHeader
      title="Voorstellingen"
      :subtitle="all ? 'Alle voorstellingen, ook de niet-actieve.' : 'De actieve voorstellingen, die te bestellen zijn.'"
    >
      <v-switch
        v-model="all"
        label="Ook niet-actieve"
        color="primary"
        density="compact"
        hide-details
        class="voorstellingen__all"
      />
      <v-btn :to="{ name: 'beheer-voorstelling-create' }" color="primary" prepend-icon="mdi-plus">
        Voorstelling toevoegen
      </v-btn>
    </PageHeader>

    <div v-if="voorstellingen.length" class="voorstellingen tt-panel">
      <div
        v-for="voorstelling in voorstellingen"
        :key="voorstelling.id ?? undefined"
        class="voorstelling-row"
        :class="{ 'voorstelling-row--inactive': !voorstelling.active }"
        @click="edit(voorstelling)"
      >
        <img
          v-if="voorstelling.poster"
          :src="voorstelling.poster"
          :alt="`poster ${voorstelling.title}`"
          class="voorstelling-row__poster"
        >
        <span v-else class="voorstelling-row__poster voorstelling-row__poster--empty">
          <v-icon>mdi-image-outline</v-icon>
        </span>

        <div class="voorstelling-row__main">
          <div class="voorstelling-row__title">
            {{ voorstelling.title }}
            <v-chip v-if="!voorstelling.active" size="x-small" variant="tonal" label>Niet actief</v-chip>
          </div>
          <div class="voorstelling-row__meta">
            <span v-for="part in meta(voorstelling)" :key="part">{{ part }}</span>
          </div>
          <!-- eslint-disable-next-line vue/no-v-html -- SanitizedHTML -->
          <div class="voorstelling-row__description" v-html="voorstelling.descriptionHtml" />
        </div>

        <div class="voorstelling-row__actions">
          <v-tooltip text="Bewerken" location="top">
            <template #activator="{ props: tooltipProps }">
              <v-btn
                v-bind="tooltipProps"
                :to="{ name: 'beheer-voorstelling-id', params: { id: voorstelling.id } }"
                icon="mdi-pencil-outline"
                variant="text"
                size="small"
                aria-label="Bewerken"
                @click.stop
              />
            </template>
          </v-tooltip>
          <v-tooltip text="Verwijderen" location="top">
            <template #activator="{ props: tooltipProps }">
              <v-btn
                v-bind="tooltipProps"
                icon="mdi-delete-outline"
                variant="text"
                size="small"
                aria-label="Verwijderen"
                @click.stop="remove(voorstelling)"
              />
            </template>
          </v-tooltip>
        </div>
      </div>
    </div>

    <p v-else-if="!loading" class="voorstellingen__empty">
      <template v-if="all">Nog geen voorstellingen.</template>
      <template v-else>Geen actieve voorstellingen. Zet "Ook niet-actieve" aan om de rest te zien.</template>
    </p>
  </div>
</template>

<script setup lang="ts">
import { type IVoorstelling, Voorstelling } from "~/models";

const { get, del } = useAPI();
const router = useRouter();

const loading = ref(true);
const all = ref(false);
const voorstellingen = ref<Voorstelling[]>([]);

async function fetch() {
  loading.value = true;
  try {
    const data = await get<IVoorstelling[]>("/voorstelling", {
      params: {
        include: ["prijzen", "uitvoeringen"],
        ...(all.value ? { all: true } : {}),
      },
    });
    voorstellingen.value = (data || []).map((voorstelling) => new Voorstelling(voorstelling));
  } finally {
    loading.value = false;
  }
}

onMounted(fetch);
watch(all, fetch);

/** bv. ["21, 22 en 30 december 2026", "3 uitvoeringen", "42 van 120 plaatsen gereserveerd"] */
function meta(voorstelling: Voorstelling) {
  const uitvoeringen = voorstelling.uitvoeringen;
  if (!uitvoeringen.length) return ["Nog geen uitvoeringen"];
  const gereserveerd = uitvoeringen.reduce((total, uitvoering) => total + (uitvoering.gereserveerd || 0), 0);
  const plaatsen = uitvoeringen.reduce((total, uitvoering) => total + (uitvoering.aantal_plaatsen || 0), 0);
  return [
    formatDateList(uitvoeringen.map((uitvoering) => uitvoering.aanvang)),
    uitvoeringen.length === 1 ? "1 uitvoering" : `${uitvoeringen.length} uitvoeringen`,
    `${gereserveerd} van ${plaatsen} plaatsen gereserveerd`,
  ];
}

function edit(voorstelling: Voorstelling) {
  router.push({ name: "beheer-voorstelling-id", params: { id: voorstelling.id } });
}

async function remove(voorstelling: Voorstelling) {
  if (!confirm(`Weet je zeker dat je "${voorstelling.title}" wilt verwijderen?`)) return;
  try {
    await del(`/voorstelling/${voorstelling.id}`);
    voorstellingen.value = voorstellingen.value.filter((other) => other.id !== voorstelling.id);
    useNotifyBus.emit({ message: `Voorstelling "${voorstelling.title}" verwijderd` });
  } catch (error) {
    useNotifyBus.emit({ message: `Verwijderen lukte niet: ${parseError(error)}`, type: "error" });
  }
}
</script>

<style lang="scss">
.voorstellingen__all {
  flex: none;
  margin-right: 8px;
}

.voorstellingen {
  overflow: hidden;
}

/* poster | titel, gegevens en omschrijving | knoppen */
.voorstelling-row {
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr) auto;
  align-items: center;
  gap: 20px;
  padding: 16px 20px;
  cursor: pointer;

  & + & {
    border-top: 1px solid var(--tt-border);
  }

  &:hover {
    background: var(--tt-tint);
  }

  &--inactive .voorstelling-row__poster,
  &--inactive .voorstelling-row__main {
    opacity: 0.6;
  }
}

.voorstelling-row__poster {
  width: 56px;
  height: 80px;
  object-fit: cover;
  border-radius: 6px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);

  &--empty {
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--tt-tint);
    box-shadow: none;
    opacity: 0.6;
  }
}

.voorstelling-row__title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 700;
  font-size: 1.05rem;
}

.voorstelling-row__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0 6px;
  font-size: 0.85rem;
  opacity: 0.75;
  margin: 2px 0 6px;

  span + span::before {
    content: "·";
    margin-right: 6px;
  }
}

/* de omschrijving ingekort tot twee regels */
.voorstelling-row__description {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  overflow: hidden;
  font-size: 0.9rem;
  line-height: 1.5;
  max-width: 80ch;

  // alinea's en regels in de html als één doorlopende tekst
  p,
  div {
    display: inline;
    margin: 0;
  }
}

.voorstelling-row__actions {
  display: flex;
  gap: 4px;
}

.voorstellingen__empty {
  font-style: italic;
  opacity: 0.7;
}

/* mobiel: knoppen onder de tekst */
@media (max-width: 600px) {
  .voorstelling-row {
    grid-template-columns: 48px minmax(0, 1fr);
    gap: 12px 16px;
  }

  .voorstelling-row__poster {
    width: 48px;
    height: 68px;
  }

  .voorstelling-row__actions {
    grid-column: 2;
    justify-content: flex-end;
  }

  // onder elkaar in plaats van met punten ertussen
  .voorstelling-row__meta {
    flex-direction: column;

    span + span::before {
      content: none;
    }
  }
}
</style>
