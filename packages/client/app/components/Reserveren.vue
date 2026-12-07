<template>
  <div class="booking-page">
    <voorstelling-header :voorstelling="voorstelling" class="booking-page__info" />

    <div v-if="reservering" class="booking-page__aside">
      <v-form
        ref="form"
        v-model="valid"
        validate-on="input"
        class="booking-card tt-panel"
        @submit.prevent="onSubmit"
      >
        <header class="booking-card__header">
          <h2>{{ reservering.id ? "Je bestelling" : "Kaarten bestellen" }}</h2>
          <DialogHelp :voorstelling="voorstelling" />
        </header>

        <v-alert v-if="reservering.ingenomen" type="warning" class="mb-4">
          Deze kaart{{ reservering.aantal > 1 ? "en zijn" : " is" }} al ingenomen op
          {{ formatDate(reservering.ingenomen, "Pp") }}
        </v-alert>

        <section class="booking-card__section">
          <h3 class="tt-section-title">{{ voorstelling.uitvoeringen.length === 1 ? "Datum" : "Kies een datum" }}</h3>
          <ReserverenUitvoeringen
            :reservering="reservering"
            :voorstelling="voorstelling"
            :display-errors="displayErrors"
          />
        </section>

        <section class="booking-card__section">
          <h3 class="tt-section-title">Kaarten</h3>
          <tickets :reservering="reservering" :rules="rules.aantal" />
        </section>

        <section class="booking-card__section">
          <h3 class="tt-section-title">Je gegevens</h3>
          <ReserverenNaam :reservering="reservering" :display-errors="displayErrors" :rules="rules" />
          <ReserverenOpmerkingen :reservering="reservering" />
        </section>

        <transition name="fade">
          <v-alert v-if="wachtrijNodig" type="warning" title="Er zijn onvoldoende plaatsen beschikbaar" class="mb-4">
            Je kunt op de wachtlijst. Betalen hoeft pas als er genoeg plaatsen vrijkomen.
            <div class="alert-help"><DialogWachtlijst /></div>

            <v-checkbox
              v-model="reservering.wachtlijst"
              :rules="rules.wachtlijst"
              label="Zet me op de wachtlijst"
              density="compact"
              hide-details="auto"
              class="mt-2"
            />
          </v-alert>
        </transition>

        <transition name="fade">
          <v-alert v-if="wachtlijst" type="info" title="Je staat op de wachtlijst" class="mb-4">
            Je krijgt automatisch bericht als er plaatsen vrijkomen.
            <div class="alert-help"><DialogWachtlijst /></div>
          </v-alert>
        </transition>

        <transition name="fade">
          <v-alert v-if="bijbetalingStatus && !loading" class="mb-4" type="info">
            <!-- eslint-disable-next-line vue/no-v-html -- SanitizedHTML -->
            <div v-html="bijbetalingStatus" />
          </v-alert>
        </transition>

        <v-alert v-if="displayErrors['general']" type="error" class="mb-4">{{
          displayErrors.general
        }}</v-alert>

        <footer class="booking-card__footer">
          <tickets-summary :reservering="reservering" />

          <v-btn
            color="primary"
            type="submit"
            size="x-large"
            block
            :loading="loading"
            :disabled="!!reservering.ingenomen || valid === false"
          >
            {{ submitText }}
          </v-btn>

          <v-btn
            v-if="reservering.id"
            variant="text"
            block
            class="booking-card__cancel mt-2"
            :disabled="!!reservering.ingenomen"
            @click.prevent="annuleren"
          >
            Alle kaarten annuleren
          </v-btn>
        </footer>
      </v-form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useVModel } from "@vueuse/core";
import type { Uitvoering } from "~/models";
import { Ticket } from "~/models";
import type { Reservering } from "~/models/Reservering";
import type { Voorstelling } from "~/models/Voorstelling";
import { SanitizedHTML } from "~/types/SanitizedHTML";

const props = defineProps<{
  voorstelling: Voorstelling;
  reservering: Reservering;
}>();

const route = useRoute();

const emit = defineEmits<{
  (e: "update:reservering", reservering: Reservering): void;
}>();

const { user } = useAuth();
const form = ref();

const reservering = useVModel(props, "reservering", emit);

const valid = ref(true);
const displayErrors: any = ref({});
const originalUitvoeringId = ref<number | null>(reservering.value.uitvoering_id);
const originalAantal = ref<number>(reservering.value.aantal);
const loading = ref(false);

const aantalKaarten = computed(
  () => reservering.value?.tickets?.reduce((aantal, t) => aantal + +t.aantal, 0) || 0,
);
const teveelKaarten = computed(() => {
  if (!reservering.value?.uitvoering) return false;
  return (
    aantalKaarten.value > reservering.value.uitvoering.aantal_plaatsen || aantalKaarten.value > 8
  );
});

const totaalBedrag = computed(
  () => reservering.value?.tickets?.reduce((totaal, t) => totaal + t.tebetalen, 0) || 0,
);

const wachtlijst = computed(() => {
  return (
    reservering.value?.id &&
    reservering.value?.wachtlijst &&
    reservering.value?.uitvoering_id === originalUitvoeringId.value
  );
});

/**
 * De datum uit de link (?uitvoering_id=…, bv. vanuit de WordPress-plugin): alleen
 * een uitvoering van deze voorstelling die nog te koop is.
 */
const uitvoeringIdFromLink = computed(() => {
  const id = Number(route.query?.uitvoering_id);
  const fromLink = props.voorstelling.uitvoeringen.find((uitvoering) => uitvoering.id === id);
  return fromLink?.verkoopbaar ? id : null;
});

const uitvoering_id = computed(() => reservering.value?.uitvoering_id || uitvoeringIdFromLink.value);

const uitvoering = computed(() => {
  return props.voorstelling.uitvoeringen.find((u) => u.id === uitvoering_id.value);
});

const wachtrijNodig = computed(() => {
  if (wachtlijst.value) return false;
  let retval = false;
  if (uitvoering.value) {
    if (uitvoering_id.value !== originalUitvoeringId.value) {
      retval =
        aantalKaarten.value > uitvoering.value.vrije_plaatsen + (uitvoering.value.te_koop || 0);
    } else {
      retval =
        aantalKaarten.value - originalAantal.value >
        uitvoering.value.vrije_plaatsen + (uitvoering.value.te_koop || 0);
    }
  }
  return retval;
});

const betaling = computed(() => totaalBedrag.value > 0);

const rules = {
  naam: [required],
  email: [required, email],
  wachtlijst: [required],
  aantal: [
    () =>
      aantalKaarten.value > 0 ||
      (reservering.value.id
        ? "Kies hoeveel kaarten je wilt, of annuleer hieronder alle kaarten"
        : "Kies hoeveel kaarten je wilt"),
    () => !teveelKaarten.value || "Er zijn niet zoveel kaarten beschikbaar",
  ],
};

const submitText = computed(() => {
  if (betaling.value && !wachtrijNodig.value && !wachtlijst.value) {
    return "Betalen";
  } else {
    return "Opslaan";
  }
});

const bijbetalingStatus = computed(() => SanitizedHTML.from(bijbetalingTekst()));

function bijbetalingTekst() {
  if (reservering.value?.id && !wachtlijst?.value) {
    const bedrag = totaalBedrag.value;
    if (bedrag < 0 && !reservering.value.teruggeefbaar) {
      return "Het bedrag zal worden teruggestort zodra de kaarten zijn verkocht";
    }
  }
  return "";
}

watch(
  uitvoering_id,
  (uitvoering_id) => {
    if (!reservering.value || !uitvoering_id) return;
    reservering.value.uitvoering = uitvoering.value as Uitvoering;
    reservering.value.uitvoering_id = uitvoering_id;
  },
  { immediate: true },
);

props.voorstelling.prijzen?.forEach((prijs) => {
  if (!reservering.value?.tickets.find((t) => t.prijs.id === prijs.id)) {
    const ticket = new Ticket({ prijs, aantal: 0 });
    reservering.value?.tickets.push(ticket);
  }
});

originalAantal.value = aantalKaarten.value;

const enigeUitvoering = props.voorstelling.uitvoeringen.length === 1 ? props.voorstelling.uitvoeringen[0] : undefined;
if (enigeUitvoering && reservering.value && !reservering.value.uitvoering_id) {
  reservering.value.uitvoering_id = enigeUitvoering.id as number;
}

function validate() {
  const valid = form.value.validate();

  return valid;
}

const serverChanges = useServerChanges();
/** na een minuut zonder betaallink: opgeven */
const PAYMENT_TIMEOUT = 60_000;

/**
 * Na versturen: naar de details (niets te betalen, of wachtlijst) of naar
 * Mollie (zodra de betaallink er is). Kijkt meteen na, en daarna opnieuw bij
 * elke melding van de server over deze reservering; geen polling.
 */
function getNextPage() {
  if (!reservering.value?.id) return;
  const id = reservering.value.id;
  const { get } = useAPI();
  const router = useRouter();
  let checking = false;
  let finished = false;

  const finish = () => {
    finished = true;
    clearTimeout(timeout);
    stopListening();
  };

  async function check() {
    if (checking || finished) return;
    checking = true;
    try {
      const actueel = await get<Reservering>(`/reservering/${id}`, {
        params: {
          include: ["tickets"],
        },
      });
      if (finished) return;
      if (actueel.wachtlijst || !(actueel.openstaandBedrag > 0)) {
        finish();
        loading.value = false;
        if (user.value) {
          router.push({ name: "beheer-reserveringen" });
        } else {
          router.push({ name: "reserveren-id-details", params: { id } });
        }
      } else if (actueel.paymentUrl) {
        finish();
        await navigateTo(actueel.paymentUrl, { external: true });
      }
    } catch (e: any) {
      displayErrors.value.general = e.message;
    } finally {
      checking = false;
    }
  }

  const timeout = setTimeout(() => {
    finish();
    loading.value = false;
    displayErrors.value.general = "Het starten van de betaling duurt te lang. Probeer het later nog eens.";
  }, PAYMENT_TIMEOUT);

  // eerst luisteren, dan nakijken: zo kan er tussendoor geen melding verloren gaan
  const stopListening = serverChanges.listen({
    reservering: id,
    onChange: (change) => {
      if (change.type === "reservering") check();
    },
    onConnect: () => check(),
  });
  check();
}

async function onSubmit() {
  if (!reservering.value) return;
  const { put, post } = useAPI();
  validate();
  if (valid.value) {
    loading.value = true;
    try {
      if (reservering.value?.id) {
        await put<Reservering>(
          `/reservering/${reservering.value.id}`,
          reservering.value.serialize(),
        );
      } else {
        const result = await post<Reservering>("/reservering", reservering.value?.serialize());
        reservering.value.id = result.id;
      }

      getNextPage();
    } catch (e: any) {
      loading.value = false;
      // ofetch: de tekst van de API staat in e.data (platte tekst of { message })
      const melding = typeof e?.data === "string" ? e.data : e?.data?.message;
      displayErrors.value = { general: melding || e?.message };
    }
  } else {
    nextTick(() => {
      const el = form.value.$el.querySelector(".v-messages__message:first-of-type");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
  }
}

async function annuleren() {
  if (!reservering.value) return;
  if (confirm("Weet je zeker dat je deze bestelling wilt annuleren?")) {
    const { del } = useAPI();
    const router = useRouter();
    await del(`/reservering/${reservering.value.id}`);
    if (user.value) {
      router.push({
        name: "beheer-reserveringen",
      });
    } else if (reservering.value.teruggeefbaar) {
      router.push({
        name: "geannuleerd",
      });
    } else {
      router.push({
        name: "reserveren-id-details",
        params: { id: reservering.value.id },
      });
    }
  }
}
</script>

<style lang="scss" scoped>
/* informatie links, bestellen rechts (blijft in beeld bij scrollen) */
.booking-page {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(360px, 420px);
  gap: 48px;
  align-items: start;
}

.booking-page .booking-page__aside {
  position: sticky;
  top: 96px;
}

@media (max-width: 960px) {
  .booking-page {
    grid-template-columns: minmax(0, 1fr);
    gap: 32px;
  }

  .booking-page .booking-page__aside {
    position: static;
  }
}

.booking-card {
  padding: 24px;
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.06);
}

.booking-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;

  .help-link {
    margin-right: -10px;
    opacity: 0.8;
  }

  h2 {
    font-size: 1.35rem;
    font-weight: 700;
    margin: 0;
  }
}

.booking-card__section {
  padding-bottom: 20px;
  margin-bottom: 20px;
  border-bottom: 1px solid var(--tt-border);
}

/* hulpknop in een melding: tekst lijnt uit met de meldingstekst */
.alert-help {
  margin: 4px 0 0 -10px;
}

/* rustig: annuleren vraagt toch nog om bevestiging */
.booking-card__cancel {
  color: rgb(var(--v-theme-on-surface)) !important;
  opacity: 0.7;
  font-weight: 500;

  &:hover {
    opacity: 1;
  }
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.5s;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
