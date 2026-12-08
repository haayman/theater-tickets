<template>
  <v-form ref="form" class="mail-page" validate-on="invalid-input lazy" @submit.prevent="submit">
    <!-- validate-on: niet bij het laden; bij Versturen (of een veld verlaten), daarna bij elke wijziging -->
    <PageHeader title="E-mail" />

    <section class="edit-section tt-panel mail-steps">
      <h2 class="edit-section__title">Zo werkt het</h2>
      <ol>
        <li>Vink de uitvoeringen aan waarvan de bezoekers de mail moeten krijgen.</li>
        <li>
          Schrijf het onderwerp en de inhoud. Met <strong>Veld invoegen</strong> zet je gegevens van de bestelling in de
          tekst, zoals de naam of een link om te wijzigen: elke bezoeker krijgt zijn eigen gegevens.
        </li>
        <li>
          Laat <strong>Test verzending</strong> aangevinkt en druk op <strong>Versturen</strong>. De mail verschijnt dan
          onderaan deze pagina, en gaat alleen naar jouw eigen e-mailadres; vink <strong>Ook naar mij mailen</strong> uit
          voor alleen het voorbeeld. De velden zijn ingevuld met een reservering van de gekozen uitvoeringen.
        </li>
        <li>Controleer de mail: tekst, opmaak en links. Pas aan en test opnieuw tot alles klopt.</li>
        <li>
          Pas dan: vink <strong>Test verzending</strong> uit en druk nog een keer op <strong>Versturen</strong>. Iedereen met een
          reservering voor de gekozen uitvoeringen krijgt de mail, ook wie op de wachtlijst staat.
        </li>
      </ol>
    </section>

    <section class="edit-section tt-panel">
      <h2 class="edit-section__title">Uitvoeringen</h2>
      <v-input :model-value="uitvoeringIds.length > 0" :rules="[uitvoeringenRule]">
        <div class="mail-uitvoeringen">
          <v-checkbox
            v-for="uitvoering in uitvoeringen"
            :key="uitvoering.id ?? undefined"
            v-model="uitvoeringIds"
            :value="uitvoering.id"
            density="compact"
            hide-details
            class="mail-uitvoering"
          >
            <template #label>
              <span class="mail-uitvoering__label">
                <span class="mail-uitvoering__title">{{ uitvoering.voorstelling?.title }}</span>
                <span class="mail-uitvoering__meta">
                  {{ formatDate(uitvoering.aanvang, "EEEE d MMMM yyyy, HH:mm") }}
                  <template v-if="uitvoering.extra_text"> · {{ uitvoering.extra_text }}</template>
                  · {{ uitvoering.gereserveerd }} gereserveerd
                </span>
              </span>
            </template>
          </v-checkbox>
        </div>
      </v-input>
    </section>

    <section class="edit-section tt-panel">
      <h2 class="edit-section__title">Bericht</h2>
      <v-text-field v-model="subject" label="Onderwerp" :rules="[required]" class="mail-page__subject" />
      <v-input :model-value="content" :rules="[required, imageRule]" class="mail-page__content">
        <RichTextEditor
          v-model="content"
          label="Inhoud"
          min-height="14em"
          :fields="editorFields"
          :open-groups="['Bezoeker', 'Links']"
          :headings="false"
          line-break-on-enter
        />
      </v-input>

      <v-alert v-if="error" type="error" class="mb-4">{{ error }}</v-alert>

      <!-- onder de tekst: die blijft in beeld terwijl je op de knop drukt -->
      <div class="mail-page__actions">
        <v-checkbox v-model="test" label="Test verzending" density="compact" hide-details />
        <v-checkbox v-if="test" v-model="mailMe" label="Ook naar mij mailen" density="compact" hide-details />
        <v-btn v-if="previewOnly" color="primary" type="submit" prepend-icon="mdi-eye-outline">Voorbeeld tonen</v-btn>
        <v-btn v-else color="primary" type="submit" prepend-icon="mdi-send-outline">Versturen</v-btn>
      </div>
    </section>

    <section v-if="result" class="edit-section tt-panel">
      <h2 class="edit-section__title">Resultaat</h2>
      <!--
        de mail zoals hij verstuurd wordt, met zijn eigen opmaak. sandbox zonder
        allow-scripts: er draait niets; allow-same-origin om de hoogte te meten
      -->
      <iframe
        v-if="result.preview"
        :srcdoc="result.preview"
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        title="Voorbeeld van de mail"
        class="mail-page__preview"
        :style="{ height: `${previewHeight}px` }"
        @load="fitPreview"
      />
      <p v-else class="mail-page__sent">{{ result.message }}</p>
    </section>
  </v-form>
</template>

<script setup lang="ts">
import { useStorage } from "@vueuse/core";
import { type IUitvoering, Uitvoering } from "~/models/Uitvoering";
import type { EditorField } from "~/types/EditorField";

definePageMeta({
  middleware: "admin",
});

const { get, post } = useAPI();

/** standaardtekst: de poster rechts naast de tekst, de naam en de link om te wijzigen */
const defaultMessage =
  '<p><span data-field="afbeelding" data-align="right">Afbeelding</span>' +
  'Hallo <span data-field="naam">Naam</span>,<br><br>' +
  'Wil je iets aan je bestelling veranderen? <span data-field="link_wijzigen">Bestelling wijzigen</span></p>';

const uitvoeringen = ref<Uitvoering[]>([]);
const uitvoeringIds = ref<number[]>([]);
const subject = useStorage("customMailSubject", "");
// html uit de editor; de oude sleutel (customMailContent) bevatte ejs
const content = useStorage("customMailHtml", defaultMessage);
/** de velden die de editor kan invoegen (naam, voorstelling, links, …) */
const fields = ref<EditorField[]>([]);
const test = ref(true);
/** bij een test: ook echt naar jezelf, of alleen het voorbeeld op de pagina */
const mailMe = ref(true);
const previewOnly = computed(() => test.value && !mailMe.value);
const error = ref("");
/** na een test de mail (html), na een echte verzending de melding van de API */
const result = ref<{ preview?: string; message?: string }>();
const previewHeight = ref(400);

/** een veld met een fout, zoals v-form het teruggeeft */
type FieldError = { id: string | number; errorMessages: string[] };
const form = ref<{ validate: () => Promise<{ valid: boolean; errors: FieldError[] }> }>();

/** de voorstellingen van de gekozen uitvoeringen, elk één keer */
const chosenVoorstellingen = computed(() => {
  const chosen = uitvoeringen.value.filter((uitvoering) => uitvoeringIds.value.includes(uitvoering.id!));
  const byId = new Map(chosen.map(({ voorstelling }) => [voorstelling?.id, voorstelling]));
  return [...byId.values()];
});

/** waarom de editor geen afbeelding kan tonen; undefined als het kan */
const imageProblem = computed(() => {
  const [voorstelling, ...others] = chosenVoorstellingen.value;
  if (!voorstelling) return "Kies eerst een uitvoering: de afbeelding hoort bij de voorstelling";
  if (others.length) {
    return "De gekozen uitvoeringen horen bij verschillende voorstellingen: welke afbeelding? Kies uitvoeringen van één voorstelling";
  }
  if (!voorstelling.poster) return `${voorstelling.title} heeft geen afbeelding`;
  return undefined;
});

/** de velden voor de editor; een afbeelding met de poster, of met de reden waarom niet */
const editorFields = computed(() =>
  fields.value.map((field) => {
    if (field.kind !== "image") return field;
    const problem = imageProblem.value;
    return problem ? { ...field, error: problem } : { ...field, image: chosenVoorstellingen.value[0]?.poster };
  }),
);

/** staat er al een afbeelding in de tekst, dan moet de voorstelling duidelijk zijn */
function imageRule(html: string) {
  const imageKeys = fields.value.filter((field) => field.kind === "image").map((field) => field.key);
  const hasImage = imageKeys.some((key) => html.includes(`data-field="${key}"`));
  return !hasImage || !imageProblem.value || imageProblem.value;
}

/** ook bij een test: de velden komen uit een reservering van de gekozen uitvoeringen */
const uitvoeringenRule = (chosen: boolean) => chosen || "Kies minstens één uitvoering";

onMounted(async () => {
  const [data, mailFields] = await Promise.all([
    get<IUitvoering[]>("/uitvoering"),
    get<EditorField[]>("/mail/fields"),
  ]);
  uitvoeringen.value = data.map((uitvoering) => new Uitvoering(uitvoering) as Uitvoering & { id: string });
  fields.value = mailFields;
});

async function submit() {
  error.value = "";
  const validation = await form.value?.validate();
  if (validation && !validation.valid) {
    scrollToFirstError(validation.errors);
    return;
  }

  try {
    const data = await post<string>(
      "/mail",
      {
        uitvoeringIds: uitvoeringIds.value,
        subject: subject.value,
        content: content.value,
        test: test.value,
        previewOnly: previewOnly.value,
      },
      // bij een test is het antwoord de mail zelf, een HTML-pagina
      { html: test.value },
    );
    result.value = test.value ? { preview: data } : { message: data };
  } catch (e) {
    error.value = parseError(e);
  }
}

/** het eerste veld met een fout midden in beeld (niet onder het vaste menu) */
function scrollToFirstError(errors: FieldError[]) {
  const first = errors[0];
  if (!first) return;
  // een tekstveld heeft het id op de <input>; een v-input zonder eigen invoer alleen op de meldingen
  const element = document.getElementById(String(first.id)) ?? document.getElementById(`${first.id}-messages`);
  element?.closest(".v-input")?.scrollIntoView({ behavior: "smooth", block: "center" });
}

/** de iframe zo hoog als de mail, zonder eigen schuifbalk */
function fitPreview(event: Event) {
  const frame = event.target as HTMLIFrameElement;
  const document = frame.contentDocument;
  if (!document) return;
  // eerst plat: anders telt de huidige hoogte van de iframe mee als hoogte van de mail
  frame.style.height = "0px";
  previewHeight.value = document.documentElement.scrollHeight;
  frame.style.height = `${previewHeight.value}px`;
}
</script>

<style lang="scss">
.mail-page {
  max-width: 900px;
}

.mail-steps ol {
  margin: 0 0 16px;
  padding-left: 1.4em;
  line-height: 1.6;
  max-width: 75ch;

  li + li {
    margin-top: 4px;
  }
}

/* ruimte voor de foutmelding onder het onderwerp, vóór het label van de inhoud */
.mail-page__subject {
  margin-bottom: 8px;
}

.mail-page__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px 16px;
  margin-bottom: 16px;

  .v-checkbox {
    flex: none;
  }
}

.mail-uitvoeringen {
  display: flex;
  flex-direction: column;
  // binnen v-input is het blok anders zo smal als de langste regel
  width: 100%;
  margin-bottom: 12px;
}

.mail-uitvoering + .mail-uitvoering {
  border-top: 1px solid var(--tt-border);
}

/* vakje op de hoogte van de titel en gelijk met de linkerkant van de velden eronder */
.mail-uitvoering .v-selection-control {
  align-items: flex-start;
}

.mail-uitvoering .v-selection-control__wrapper {
  margin-top: 5px;
  margin-left: -6px;
}

.mail-uitvoering .v-label {
  width: 100%;
  padding: 8px 0 8px 12px;
  opacity: 1;
}

.mail-uitvoering__label {
  display: flex;
  flex-direction: column;
}

.mail-uitvoering__title {
  font-weight: 600;
}

.mail-uitvoering__meta {
  font-size: 0.85rem;
  opacity: 0.75;
}

/* de inhoud is een sjabloon met codes als <%=naam%>: vaste letterbreedte leest makkelijker */
/* over de volle breedte (de v-input krimpt hem anders); een foutmelding direct eronder */
.mail-page__content .rich-text {
  flex: 1;
  min-width: 0;
  margin-bottom: 4px;
}

.mail-page__preview {
  display: block;
  width: 100%;
  margin-bottom: 16px;
  border: 1px solid var(--tt-border);
  border-radius: var(--tt-radius-small);
}

.mail-page__sent {
  margin: 0 0 16px;
}
</style>
