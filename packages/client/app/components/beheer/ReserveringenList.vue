<!-- eslint-disable vue/valid-v-slot -->
<template>
  <v-card v-if="reserveringen.length" class="reserveringen">
    <div class="reserveringen__header">
      <h2 class="reserveringen__title">
        <!-- 'Gereserveerd' of 'Wachtlijst' -->
        <slot>Titel</slot>
        <span class="reserveringen__count">{{ totaalAantal }} {{ totaalAantal === 1 ? "kaart" : "kaarten" }}</span>
      </h2>

      <div class="reserveringen__tools noprint">
        <span v-if="aantalIngenomen" class="reserveringen__ingenomen">
          <v-icon size="small">mdi-check-circle-outline</v-icon>
          {{ aantalIngenomen }} van de {{ totaalAantal }} ingenomen
        </span>
        <v-text-field
          v-model="filter"
          placeholder="Zoek op naam of e-mail"
          prepend-inner-icon="mdi-magnify"
          density="compact"
          hide-details
          clearable
          class="reserveringen__search"
          @focus="$event.target.select()"
        />
      </div>
    </div>

    <v-data-table
      :headers="headers"
      class="reserveringen-list"
      :items="reserveringen"
      item-key="id"
      :search="filter"
      :filter-keys="['naam', 'email', 'opmerking_gebruiker']"
      disable-pagination
      hide-default-footer
      :items-per-page="0"
      @click:row="gotoReservation"
    >
      <template #item.naam="{ item }">
        <div class="naam">
          <v-tooltip v-if="item.ingenomen" text="Ingenomen" location="top">
            <template #activator="{ props: tooltipProps }">
              <v-icon v-bind="tooltipProps" size="small" color="success" aria-label="Ingenomen">mdi-check</v-icon>
            </template>
          </v-tooltip>
          {{ addBreaks(item.naam) }}
        </div>
        <div class="email noprint">{{ addBreaks(item.email) }}</div>
      </template>

      <template #item.uitvoering="{ item }">
        <span class="nowrap">{{ item.uitvoering ? formatDate(item.uitvoering.aanvang, "EEE d MMM HH:mm") : "" }}</span>
      </template>

      <template #item.created_at="{ item }">
        <span class="nowrap">{{ formatDate(item.created_at, "d MMM, HH:mm") }}</span>
      </template>

      <template #item.tickets="{ item }">
        <div class="tickets-cell">
          <span v-for="ticket in item.tickets.filter((ticket) => ticket.aantal)" :key="ticket.id">
            {{ ticket.aantal }} × {{ ticket.prijs.description }}
            <span class="tickets-cell__amount">{{ formatMoney(ticket.aantal * ticket.prijs.prijs) }}</span>
          </span>
        </div>
      </template>

      <template #item.status="{ item }">
        <v-chip v-if="item.status" size="small" variant="tonal" :color="statusColor(item.status)" label>
          {{ statusLabel(item.status) }}
        </v-chip>
      </template>

      <template #item.opmerking_gebruiker="{ item }">
        <div class="opmerking">{{ item.opmerking_gebruiker }}</div>
      </template>

      <template #item.actions="{ item }">
        <div v-if="isAdministrator" class="acties noprint">
          <v-tooltip v-for="action in actions(item)" :key="action.label" :text="action.label" location="top">
            <template #activator="{ props: tooltipProps }">
              <v-btn
                v-bind="tooltipProps"
                :icon="action.icon"
                :aria-label="action.label"
                variant="text"
                size="small"
                @click.stop="action.run(item)"
              />
            </template>
          </v-tooltip>
        </div>
      </template>
    </v-data-table>
  </v-card>
</template>

<script setup lang="ts">
import type { Reservering } from "~/models";

const { get, del } = useAPI();
const { isAdministrator } = useAuth();

const props = defineProps<{
  reserveringen: Reservering[];
  uitvoeringId: number | null;
}>();

const emit = defineEmits<{
  (event: "refresh"): void;
}>();

const filter = ref("");

const hasOpmerkingen = computed(() => props.reserveringen.find((r) => r.opmerking_gebruiker));
const hasAantekeningen = computed(() => props.reserveringen.find((r) => r.opmerking));
const totaalAantal = computed(() =>
  props.reserveringen.reduce((totaal, reservering) => totaal + reservering.aantal, 0),
);

const aantalIngenomen = computed(() => {
  return props.reserveringen
    .filter((r) => r.ingenomen)
    .reduce((totaal, reservering) => totaal + reservering.aantal, 0);
});

const headers = computed(() => [
  { title: "Naam", key: "naam" },
  ...(!props.uitvoeringId ? [{ title: "Voorstelling", key: "uitvoering", sortable: false }] : []),
  { title: "Besteld", key: "created_at", sortable: true },
  { title: "Kaarten", key: "tickets", sortable: false },
  { title: "Status", key: "status", sortable: true },
  ...(hasOpmerkingen.value ? [{ title: "Opmerking", key: "opmerking_gebruiker", sortable: false }] : []),
  ...(hasAantekeningen.value ? [{ title: "Aantekeningen", key: "opmerking", sortable: false }] : []),
  // de knoppen hebben op papier geen zin: de hele kolom niet afdrukken
  ...(isAdministrator.value
    ? [
        {
          title: "",
          key: "actions",
          sortable: false,
          align: "end" as const,
          headerProps: { class: "noprint" },
          cellProps: { class: "noprint" },
        },
      ]
    : []),
]);

/** de knoppen van de beheerder bij een reservering; het label is ook de tooltip */
function actions(reservering: Reservering) {
  return [
    { label: "Ticket opnieuw versturen", icon: "mdi-ticket-outline", run: resend },
    ...(reservering.openstaandBedrag > 0
      ? [{ label: "Betalingsverzoek versturen", icon: "mdi-credit-card-outline", run: reminder }]
      : []),
    { label: "Verwijderen", icon: "mdi-delete-outline", run: remove },
  ];
}

/** betaalstatus van Mollie in gewone taal */
const STATUS_LABELS: Record<string, string> = {
  paid: "Betaald",
  open: "Open",
  pending: "In behandeling",
  authorized: "Goedgekeurd",
  expired: "Verlopen",
  canceled: "Geannuleerd",
  failed: "Mislukt",
};

function statusLabel(status: string) {
  return STATUS_LABELS[status] ?? status;
}

function statusColor(status: string) {
  if (status === "paid") return "success";
  if (["expired", "canceled", "failed"].includes(status)) return "error";
  return "warning";
}

// voeg een ZERO-WIDTH-SPACE karakter toe aan elk non-word character
function addBreaks(string: string) {
  // return string;
  return string.replace(/([^\w])/g, "$&\u200B");
}

async function remove(reservering: Reservering) {
  try {
    if (confirm("Weet je zeker dat je deze reservering wilt verwijderen")) {
      await del(`/reservering/${reservering.id}`);
      useNotifyBus.emit({ message: `Ticket ${reservering.email} verwijderd` });
      emit("refresh");
    }
  } catch (e) {
    useNotifyBus.emit({
      message: `Fout bij verwijderen ticket ${reservering.email}: ${e}`,
      type: "error",
    });
  }
}

async function reminder(reservering: Reservering) {
  try {
    await get(`/reservering/${reservering.id}/resend`);
    useNotifyBus.emit({ message: `Betalingsherinnering ${reservering.email} verzonden` });
  } catch (e) {
    useNotifyBus.emit({
      message: `Fout bij versturen betalingsherinnering ${reservering.email}: ${e}`,
      type: "error",
    });
  }
}

async function resend(reservering: Reservering) {
  try {
    await get(`/reservering/${reservering.id}/resend`);
    useNotifyBus.emit({ message: `Ticket ${reservering.email} verzonden` });
  } catch (e) {
    useNotifyBus.emit({
      message: `Fout bij versturen ticket ${reservering.email}: ${e}`,
      type: "error",
    });
  }
}

function gotoReservation(_pointerEvent: any, { item }: { item: Reservering }) {
  const reservering = item;
  const router = useRouter();
  router.push({ name: "reserveren-id-details", params: { id: reservering.id } });
}
</script>

<style lang="scss">
.reserveringen {
  padding: 8px 0 0;
  margin-bottom: 24px;
}

.reserveringen__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 24px;
  padding: 12px 20px 16px;
}

.reserveringen__title {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 1.25rem;
  font-weight: 700;
  margin: 0;
}

.reserveringen__count {
  font-family: var(--tt-font-body);
  font-size: 0.9rem;
  font-weight: 400;
  opacity: 0.65;
}

.reserveringen__tools {
  display: flex;
  align-items: center;
  gap: 16px;
}

.reserveringen__ingenomen {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.9rem;
  opacity: 0.8;
  white-space: nowrap;
}

.reserveringen__search {
  width: 280px;
}

.reserveringen-list {
  cursor: pointer;

  .naam {
    font-weight: 600;
    max-width: 18em;
  }

  .email {
    font-size: 0.85rem;
    opacity: 0.7;
    max-width: 18em;
  }

  .nowrap {
    white-space: nowrap;
  }

  .tickets-cell {
    display: flex;
    flex-direction: column;
    font-size: 0.9rem;
    padding: 6px 0;
    white-space: nowrap;
  }

  .tickets-cell__amount {
    margin-left: 4px;
    opacity: 0.65;
  }

  .opmerking {
    font-size: 0.9rem;
    max-width: 20em;
  }

  .acties {
    display: flex;
    justify-content: flex-end;
    opacity: 0.7;
  }

  tr:hover .acties {
    opacity: 1;
  }
}

/* afdrukken: de tabel past op de pagina (geen schuifbalk), tekst mag afbreken */
@media print {
  .reserveringen {
    border: none !important;
    padding: 0;
  }

  .reserveringen__header {
    padding: 8px 0;
  }

  .reserveringen-list {
    .v-table__wrapper {
      overflow: visible !important;
    }

    table {
      width: 100%;
    }

    th,
    td {
      padding: 4px 6px !important;
      height: auto !important;
      font-size: 0.8rem !important;
    }

    th {
      white-space: normal !important;
      letter-spacing: 0 !important;
      font-size: 0.7rem !important;
    }

    // één lettergrootte in de hele tabel
    td * {
      font-size: inherit !important;
    }

    td {
      overflow-wrap: anywhere;
    }

    .nowrap,
    .tickets-cell {
      white-space: normal;
    }

    .naam,
    .email,
    .opmerking {
      max-width: none;
    }

    // de status als gewone tekst
    .v-chip {
      padding: 0;
      height: auto;
      background: none !important;
      color: inherit !important;
    }

    .v-chip__underlay {
      display: none;
    }
  }

  // regels niet over twee pagina's verdelen
  .reserveringen-list tr {
    break-inside: avoid;
  }
}

.v-data-table-footer {
  display: none !important;
}
</style>
