<template>
  <v-form v-if="voorstelling" class="voorstelling-edit" @submit.prevent="save">
    <PageHeader
      :title="voorstelling.title || 'Nieuwe voorstelling'"
      :subtitle="voorstelling.id ? 'Voorstelling bewerken' : 'Voorstelling toevoegen'"
    >
      <!-- :active: de link naar het overzicht is "actief" op elke pagina eronder -->
      <v-btn variant="text" :to="{ name: 'beheer-voorstelling' }" :active="false">Annuleren</v-btn>
      <v-btn type="submit" color="primary">{{ voorstelling.id ? "Opslaan" : "Toevoegen" }}</v-btn>
    </PageHeader>

    <v-alert v-if="errors['general']" type="error" class="mb-6">
      {{ errors.general }}
    </v-alert>

    <section class="edit-section tt-panel">
      <h2 class="edit-section__title">Gegevens</h2>
      <div class="edit-gegevens">
        <div class="edit-gegevens__fields">
          <v-switch
            v-model="voorstelling.active"
            label="Actief"
            color="primary"
            hint="Alleen actieve voorstellingen zijn te bestellen"
            persistent-hint
          />
          <v-text-field v-model="voorstelling.title" required label="Titel" />
          <RichTextEditor v-model="voorstelling.description" label="Omschrijving" min-height="8em" />
          <v-text-field v-model="voorstelling.url" label="Website (meer informatie)" type="url" />
          <RichTextEditor v-model="voorstelling.locatie" label="Locatie" />
          <RichTextEditor v-model="voorstelling.opmerkingen" label="Opmerkingen" />
        </div>

        <div class="edit-gegevens__images">
          <v-text-field
            v-model="voorstelling.poster"
            label="Poster (adres van de afbeelding)"
            type="url"
            hint="Ook gebruikt in de lijsten"
            persistent-hint
          />
          <img v-if="voorstelling.poster" :src="voorstelling.poster" alt="poster" class="edit-poster" >
        </div>
      </div>
    </section>

    <section class="edit-section tt-panel">
      <h2 class="edit-section__title">Prijzen</h2>
      <div class="edit-rows">
        <div v-for="bestaand in voorstelling.prijzen" :key="bestaand.id ?? bestaand.description" class="prijs-row">
          <v-text-field v-model="bestaand.description" label="Omschrijving" />
          <v-text-field v-model.number="bestaand.prijs" label="Prijs" prefix="€" type="number" step="0.01" min="0" />
          <v-select v-model="bestaand.role" :items="roles" label="Uitgifte door" />
          <v-tooltip text="Prijs verwijderen" location="top">
            <template #activator="{ props: tooltipProps }">
              <v-btn
                v-bind="tooltipProps"
                icon="mdi-delete-outline"
                variant="text"
                size="small"
                aria-label="Prijs verwijderen"
                @click.prevent="deletePrijs(bestaand)"
              />
            </template>
          </v-tooltip>
        </div>

        <div class="prijs-row edit-rows__new">
          <v-text-field v-model="prijs.description" label="Nieuwe prijs" placeholder="bv. kinderen" />
          <v-text-field v-model.number="prijs.prijs" label="Prijs" prefix="€" type="number" step="0.01" min="0" />
          <v-select v-model="prijs.role" :items="roles" label="Uitgifte door" />
          <v-btn variant="tonal" color="primary" prepend-icon="mdi-plus" aria-label="Prijs toevoegen" @click.prevent="addPrijs()">
            Toevoegen
          </v-btn>
        </div>
      </div>
    </section>

    <section class="edit-section tt-panel">
      <h2 class="edit-section__title">Uitvoeringen</h2>
      <div class="edit-rows">
        <BeheerVoorstellingEditUitvoering
          v-for="(bestaand, index) in voorstelling.uitvoeringen"
          :key="index"
          :uitvoering="bestaand"
          :deletable="true"
          @delete="deleteUitvoering"
        />
        <BeheerVoorstellingEditUitvoering
          :uitvoering="uitvoering"
          :deletable="false"
          class="edit-rows__new"
          @save="addUitvoering"
        />
      </div>
    </section>

    <v-alert v-if="errors['general']" type="error" class="mb-4">
      {{ errors.general }}
    </v-alert>

    <div class="voorstelling-edit__actions">
      <!-- :active: de link naar het overzicht is "actief" op elke pagina eronder -->
      <v-btn variant="text" :to="{ name: 'beheer-voorstelling' }" :active="false">Annuleren</v-btn>
      <v-btn type="submit" color="primary">{{ voorstelling.id ? "Opslaan" : "Toevoegen" }}</v-btn>
    </div>
  </v-form>
</template>

<script setup lang="ts">
import { addDays } from "date-fns";
import { useVModel } from "@vueuse/core";
import { Prijs } from "~/models/Prijs";
import { Uitvoering } from "~/models/Uitvoering";
import type { Voorstelling } from "~/models";
import { RoleList } from "~/models/Role";

const props = defineProps<{
  voorstelling: Voorstelling;
}>();

const emit = defineEmits<{
  (event: "voorstelling", voorstelling: Voorstelling): void;
}>();

const prijs = ref<Prijs>(new Prijs());
const uitvoering = ref<Uitvoering>(new Uitvoering({ voorstelling: props.voorstelling }));
const errors = ref<any>({});
const dirty = ref(false);

// elke wijziging aan dezelfde voorstelling telt als "niet opgeslagen";
// een andere (nieuw geladen) voorstelling begint schoon
watch(
  () => props.voorstelling,
  (nieuw, oud) => (dirty.value = nieuw === oud),
  { deep: true },
);

const router = useRouter();
const { put, post } = useAPI();

const roles = computed(() => {
  return [
    { title: "Iedereen", value: null },
    ...RoleList.map((role) => ({ title: role.description, value: role.id })),
  ];
});

onBeforeRouteLeave((to, from, next) => {
  if (!dirty.value) {
    next();
    return;
  }

  if (confirm("Nog niet opgeslagen\n. Weet je zeker dat je de pagina wilt verlaten?")) {
    next();
  } else {
    next(false);
  }
});

function copyUitvoering() {
  const lastUitvoering = props.voorstelling.uitvoeringen.at(-1);
  if (lastUitvoering) {
    const { aantal_plaatsen, aanvang, deur_open } = lastUitvoering;
    uitvoering.value = new Uitvoering({
      aantal_plaatsen,
      aanvang: addDays(aanvang, 1),
      deur_open: addDays(deur_open, 1),
    });
  } else {
    uitvoering.value = new Uitvoering();
  }
}
onMounted(() => {
  copyUitvoering();
});

const voorstelling = useVModel(props, "voorstelling", emit);

function addPrijs() {
  voorstelling.value.prijzen.push(prijs.value);
  voorstelling.value.prijzen = [...voorstelling.value.prijzen].sort((a, b) => +b.prijs - +a.prijs);

  prijs.value = new Prijs();
}

function deletePrijs(prijs: Prijs) {
  if (!prijs.id || confirm("Weet je zeker dat je deze prijs wilt verwijderen?")) {
    voorstelling.value.prijzen = voorstelling.value.prijzen
      .filter((p) => p !== prijs)
      .sort((a, b) => b.prijs - a.prijs);
  }
}

function addUitvoering() {
  voorstelling.value.uitvoeringen.push(uitvoering.value);
  voorstelling.value.uitvoeringen = [...voorstelling.value.uitvoeringen].sort(
    (a, b) => a.aanvang.getTime() - b.aanvang.getTime(),
  );

  copyUitvoering();
}

function deleteUitvoering(uitvoering: Uitvoering) {
  voorstelling.value.uitvoeringen = voorstelling.value.uitvoeringen
    .filter((u) => u !== uitvoering)
    .sort((a, b) => a.aanvang.getTime() - b.aanvang.getTime());
}

async function save() {
  try {
    if (voorstelling.value.id) {
      await put(`/voorstelling/${voorstelling.value.id}`, voorstelling.value.serialize());
      dirty.value = false;
      router.push({ name: "beheer-voorstelling" });
    } else {
      // nieuw: verder op de bewerkpagina van de net aangemaakte voorstelling
      const { id } = await post<{ id: number }>(`/voorstelling/`, voorstelling.value.serialize());
      dirty.value = false;
      router.push({ name: "beheer-voorstelling-id", params: { id } });
    }
  } catch (error) {
    errors.value = { general: parseError(error) };
  }
}
</script>
<style lang="scss">
.edit-section {
  padding: 20px 24px 8px;
  margin-bottom: 24px;
}

.edit-section__title {
  font-size: 1.15rem;
  font-weight: 700;
  margin: 0 0 16px;
}

/* tekstvelden | afbeeldingen */
.edit-gegevens {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  gap: 8px 32px;
}

.edit-gegevens__fields .v-switch {
  margin-bottom: 20px;
}

.edit-poster {
  display: block;
  max-width: 200px;
  max-height: 280px;
  margin: 12px 0 24px;
  border-radius: var(--tt-radius-small);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
}

/* rijen met velden (prijzen, uitvoeringen); de laatste is om toe te voegen */
.edit-rows {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-bottom: 16px;
}

.edit-rows__new {
  margin-top: 8px;
  padding: 12px 12px 0;
  border-radius: var(--tt-radius-small);
  background: var(--tt-tint);
}

/* omschrijving | prijs | uitgifte | knop */
.prijs-row {
  display: grid;
  grid-template-columns: minmax(0, 2fr) 140px minmax(0, 1.5fr) 120px;
  align-items: start;
  gap: 0 16px;

  > .v-btn {
    margin-top: 8px;
    justify-self: start;
  }
}

.voorstelling-edit__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

@media (max-width: 800px) {
  .edit-gegevens {
    grid-template-columns: minmax(0, 1fr);
  }

  .prijs-row {
    grid-template-columns: minmax(0, 1fr) 120px;
  }

  .prijs-row + .prijs-row:not(.edit-rows__new) {
    border-top: 1px solid var(--tt-border);
    padding-top: 12px;
  }
}
</style>
