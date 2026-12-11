<template>
  <div v-if="reservering" class="reservering-details">
    <!-- uitkomst van de vorige stap (geslaagd, betaald, mislukt) -->
    <slot :reservering="reservering" />

    <!-- zoals het bewerkscherm: de voorstelling links, de reservering rechts -->
    <div class="reservering-details__layout">
      <voorstelling-header v-if="voorstelling" :voorstelling="voorstelling" class="reservering-details__voorstelling" />

      <div class="reservering-details__aside" :class="{ 'reservering-details__aside--kassa': isKassa }">
        <section class="reservering-card tt-panel">
          <h2 class="reservering-card__title">{{ cardTitle }}</h2>

          <!-- de kassa ziet dit bij de qr-code (kassa-panel) -->
          <v-alert v-if="reservering.ingenomen && !isKassa" type="warning" variant="tonal" class="mb-4">
            {{ ingenomenText }}
          </v-alert>

          <dl class="details-list">
            <dt>Naam</dt>
            <dd>{{ reservering.naam }}</dd>

            <dt>E-mail</dt>
            <dd class="details-list__email">{{ reservering.email }}</dd>

            <template v-if="reservering.uitvoering">
              <dt>{{ texts.voorstellingLabel }}</dt>
              <dd>
                <div class="details-list__strong">{{ voorstelling?.title }}</div>
                <div>{{ aanvangText }}</div>
              </dd>
            </template>

            <dt>{{ texts.ticketsLabel }}</dt>
            <dd>
              <ul class="ticket-lines">
                <li v-for="ticket in tickets" :key="ticket.id">
                  <span class="ticket-lines__name">
                    {{ ticket.aantal }} × {{ ticket.prijs.description }}
                    <span v-if="ticketNote(ticket)" class="ticket-lines__note">{{ ticketNote(ticket) }}</span>
                  </span>
                  <span class="ticket-lines__amount">{{ formatMoney(ticket.totaal) }}</span>
                </li>
                <li v-if="tickets.length > 1" class="ticket-lines__total">
                  <span>Totaal</span>
                  <span class="ticket-lines__amount">{{ formatMoney(totaal) }}</span>
                </li>
              </ul>
            </dd>

            <template v-if="reservering.opmerking_gebruiker">
              <dt>Opmerking</dt>
              <dd>{{ reservering.opmerking_gebruiker }}</dd>
            </template>

            <template v-if="reservering.opmerking">
              <dt>Aantekening</dt>
              <dd>{{ reservering.opmerking }}</dd>
            </template>
          </dl>

          <v-alert v-if="reservering.wachtlijst" type="info" variant="tonal" class="mt-4">
            {{ user ? "Staat" : "Je staat" }} op de wachtlijst. Betalen hoeft pas als er plaats is.
          </v-alert>

          <v-alert v-else-if="reservering.saldo < 0" type="warning" variant="tonal" class="mt-4">
            <div class="reservering-card__saldo">
              <span>Nog te betalen: <strong>{{ formatMoney(-reservering.saldo) }}</strong></span>
              <v-btn color="primary" :to="{ name: 'reserveren-id-betalen', params: { id: reservering.id } }">
                Betalen
              </v-btn>
            </div>
          </v-alert>

          <v-alert v-else-if="reservering.saldo > 0" type="info" variant="tonal" class="mt-4">
            Tegoed: <strong>{{ formatMoney(reservering.saldo) }}</strong>.
            {{ refundText }}
          </v-alert>

          <div v-if="!reservering.ingenomen" class="reservering-card__actions noprint">
            <v-btn
              v-if="!reservering.ingenomen"
              :color="wordtIngenomen ? undefined : 'primary'"
              :variant="wordtIngenomen ? 'tonal' : 'flat'"
              prepend-icon="mdi-pencil-outline"
              :to="{ name: 'reserveren-id', params: { id: reservering.id } }"
            >
              Wijzigen
            </v-btn>
          </div>
        </section>

        <qr v-if="qrVisible" :reservering="reservering" />

        <!-- de kassa: na het scannen meteen de knop of de waarschuwing, zonder scrollen -->
        <section v-if="isKassa" class="kassa-panel tt-panel noprint">
          <template v-if="wordtIngenomen">
            <p class="kassa-panel__summary">{{ reservering.naam }} · {{ aantalText }}</p>
            <v-btn color="primary" size="x-large" block prepend-icon="mdi-check" @click="innemen">
              Gezien bij kassa
            </v-btn>
          </template>
          <v-alert v-else-if="reservering.ingenomen" type="warning" variant="tonal">
            {{ ingenomenText }}
          </v-alert>
        </section>
      </div>
    </div>

    <template v-if="isStaff">
      <payments v-if="reservering.payments.length" :payments="reservering.payments" />
      <logs v-if="reservering.logs.length" :logs="reservering.logs" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { Reservering } from "../models/Reservering";
import type { IReservering } from "../models/Reservering";
import type { Ticket } from "~/models";

const { showQr = true } = defineProps<{
  showQr?: boolean;
}>();

const reservering = ref<Reservering | null>(null);

const { isKassa, isAdministrator, user } = useAuth();
const { texts } = useAppConfig();

/** betalingen en voortgang zijn alleen voor de beheerder en de kassa */
const isStaff = computed(() => isAdministrator.value || isKassa.value);

const voorstelling = computed(() => reservering.value?.uitvoering?.voorstelling);

/** bv. "zaterdag 4 december 2027, 20:00 uur" */
const aanvangText = computed(() => {
  const uitvoering = reservering.value?.uitvoering;
  if (!uitvoering) return "";
  const aanvang = formatDate(uitvoering.aanvang, "EEEE d MMMM yyyy, HH:mm 'uur'");
  return uitvoering.extra_text ? `${aanvang} · ${uitvoering.extra_text}` : aanvang;
});

const tickets = computed(() => reservering.value?.tickets.filter((ticket) => ticket.aantal) ?? []);
const totaal = computed(() => tickets.value.reduce((sum, ticket) => sum + ticket.totaal, 0));

/** voor een bezoeker: kaarten, of nog een bestelling zolang hij op de wachtlijst staat */
const cardTitle = computed(() => {
  if (user.value) return "Bestelling";
  return reservering.value?.wachtlijst ? "Je bestelling" : texts.yourTickets;
});

const qrVisible = computed(() => showQr && !reservering.value?.wachtlijst);

/** kaarten die te koop staan of op terugbetaling wachten */
function ticketNote(ticket: Ticket) {
  const notes = [];
  if (ticket.aantalTekoop) notes.push(`${ticket.aantalTekoop} te koop`);
  if (ticket.aantalTerugbetalen) notes.push(`${ticket.aantalTerugbetalen} wacht op terugbetaling`);
  return notes.length ? `waarvan ${notes.join(" en ")}` : "";
}

const refundText = computed(() =>
  reservering.value?.teruggeefbaar
    ? "Het bedrag zal z.s.m. teruggestort worden"
    : "Het bedrag zal teruggestort worden zodra de kaarten opnieuw verkocht zijn",
);

/** bv. "2 kaarten": de kaarten zoals ze in de lijst staan */
const aantalKaarten = computed(() => tickets.value.reduce((sum, ticket) => sum + ticket.aantal, 0));
const aantalText = computed(() => `${aantalKaarten.value} ${aantalKaarten.value === 1 ? texts.ticketOne : texts.ticketMany}`);

const ingenomenText = computed(() => {
  const ingenomen = reservering.value?.ingenomen;
  if (!ingenomen) return "";
  const collected = aantalKaarten.value > 1 ? texts.collectedMany : texts.collectedOne;
  return `${collected} op ${formatDate(ingenomen, "EEEE d MMMM yyyy 'om' HH:mm")}`;
});

const wordtIngenomen = computed(
  () => reservering.value?.id && !reservering.value?.ingenomen && isKassa.value,
);

const router = useRouter();
const route = useRoute();
const { get, put } = useAPI();

watch(
  () => route.params.id,
  (id) => fetch(id as string),
  { immediate: true },
);

async function fetch(id: string) {
  try {
    const data = await get<IReservering>(`/reservering/${id}`, {
      params: {
        include: isStaff.value ? ["tickets", "payments", "logs"] : ["tickets"],
      },
    });
    reservering.value = new Reservering(data);
  } catch (e) {
    console.error(e);
    router.replace({ name: "not-found", params: route.params });
  }
}

async function innemen() {
  if (!reservering.value) return;
  // meld terug dat de kaarten zijn ingenomen
  const data = await put<IReservering>(`/reservering/${reservering.value.id}/ingenomen`, {
    ingenomen: new Date(),
  });
  reservering.value.ingenomen = new Date(data.ingenomen);
}
</script>

<style lang="scss">
/* voorstelling links, reservering en qr-code rechts; zoals het bewerkscherm */
.reservering-details__layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(360px, 420px);
  gap: 48px;
  align-items: start;
  margin-bottom: 24px;
}

.reservering-details__aside {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* de kassa: qr-code en knop bovenaan, de gegevens eronder */
.reservering-details__aside--kassa .reservering-card {
  order: 1;
}

.kassa-panel {
  padding: 16px 24px 20px;
}

.kassa-panel__summary {
  margin: 0 0 12px;
  font-size: 1.15rem;
  font-weight: 600;
  text-align: center;
}

.reservering-card {
  padding: 24px;
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.06);
}

.reservering-card__title {
  font-size: 1.35rem;
  font-weight: 700;
  margin: 0 0 20px;
}

.details-list {
  display: grid;
  grid-template-columns: 100px minmax(0, 1fr);
  gap: 12px 16px;
  margin: 0;

  dt {
    opacity: 0.7;
  }

  dd {
    margin: 0;
  }
}

.details-list__strong {
  font-weight: 600;
}

.details-list__email {
  overflow-wrap: anywhere;
}

.ticket-lines {
  list-style: none;
  padding: 0;
  margin: 0;

  li {
    display: flex;
    justify-content: space-between;
    gap: 16px;

    & + li {
      margin-top: 4px;
    }
  }
}

.ticket-lines__note {
  display: block;
  font-size: 0.85rem;
  opacity: 0.7;
}

.ticket-lines__amount {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.ticket-lines__total {
  padding-top: 6px;
  border-top: 1px solid var(--tt-border);
  font-weight: 600;
}

.reservering-card__saldo {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
}

.reservering-card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--tt-border);
}

/*
 * smal scherm: alles onder elkaar. De qr-code komt bovenaan, direct onder de
 * melding (geslaagd, betaald): handig bij de kassa. De tussenliggende blokken
 * doen dan niet mee (display: contents), zodat de volgorde vrij te kiezen is.
 */
@media (max-width: 960px) {
  .reservering-details {
    display: flex;
    flex-direction: column;
  }

  .reservering-details__layout,
  .reservering-details__aside {
    display: contents;
  }

  .reservering-details > .result-message {
    order: -2;
  }

  .reservering-details .qr,
  .reservering-details .kassa-panel {
    order: -1;
  }

  .reservering-details .qr,
  .reservering-details .kassa-panel,
  .reservering-card,
  .reservering-details__voorstelling {
    margin-bottom: 24px;
  }
}

@media (max-width: 500px) {
  .reservering-card {
    padding: 16px;
  }

  .details-list {
    grid-template-columns: minmax(0, 1fr);
    gap: 2px;

    dd + dt {
      margin-top: 10px;
    }
  }
}
</style>
