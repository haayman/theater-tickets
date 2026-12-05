<template>
  <div>
    <PageHeader title="Logs" subtitle="Wat er met de reserveringen is gebeurd, nieuwste eerst.">
      <v-text-field
        v-model="filter"
        placeholder="Zoek op naam, e-mail of bericht"
        prepend-inner-icon="mdi-magnify"
        density="compact"
        hide-details
        clearable
        class="loglist__search"
        @focus="$event.target.select()"
      />
    </PageHeader>

    <!-- laadt de volgende pagina zodra het einde in beeld komt; key: opnieuw beginnen na zoeken -->
    <v-infinite-scroll :key="generation" class="loglist tt-panel" color="primary" @load="load">
      <section v-for="day in days" :key="day.key" class="loglist__day">
        <h2 class="loglist__day-title tt-section-title">{{ day.title }}</h2>

        <div
          v-for="log in day.logs"
          :key="log.id"
          class="loglist__row"
          :class="{ 'loglist__row--link': log.reservering }"
          @click="goto(log)"
        >
          <span class="loglist__time">{{ formatDate(log.created_at, "HH:mm") }}</span>

          <span v-if="log.reservering" class="loglist__who">
            <!-- eslint-disable vue/no-v-html -- SanitizedHTML -->
            <span class="loglist__name" v-html="emphasizeFilter(log.reservering.naam)" />
            <span class="loglist__email" v-html="emphasizeFilter(log.reservering.email)" />
            <!-- eslint-enable vue/no-v-html -->
          </span>
          <span v-else class="loglist__who loglist__who--gone">reservering verwijderd</span>

          <!-- eslint-disable-next-line vue/no-v-html -- SanitizedHTML -->
          <span class="loglist__message" v-html="emphasizeFilter(log.text)" />

          <span class="loglist__open">
            <v-tooltip v-if="log.reservering" text="Openen in nieuw venster" location="top">
              <template #activator="{ props: tooltipProps }">
                <v-btn
                  v-bind="tooltipProps"
                  :href="href(log)"
                  target="_blank"
                  icon="mdi-open-in-new"
                  variant="text"
                  size="small"
                  aria-label="Openen in nieuw venster"
                  @click.stop
                />
              </template>
            </v-tooltip>
          </span>
        </div>
      </section>

      <template #empty>
        <p class="loglist__status">
          <template v-if="logs.length">Geen oudere regels.</template>
          <template v-else-if="filter">Niets gevonden.</template>
          <template v-else>Nog geen logs.</template>
        </p>
      </template>

      <template #error="{ props: retryProps }">
        <p class="loglist__status loglist__status--error">
          De logs konden niet worden opgehaald.
          <v-btn v-bind="retryProps" variant="text" size="small">Opnieuw</v-btn>
        </p>
      </template>
    </v-infinite-scroll>
  </div>
</template>

<script setup lang="ts">
import { useDebounceFn } from "@vueuse/core";
import { isToday, isYesterday } from "date-fns";
import { type ILog, Log } from "~/models";
import { SanitizedHTML } from "~/types/SanitizedHTML";

/** regels per keer */
const PAGE_SIZE = 20;

/** wat v-infinite-scroll na het laden wil weten: meer (ok), alles binnen (empty) of fout */
type LoadStatus = "ok" | "empty" | "error";

const router = useRouter();
const { get } = useAPI();

const filter = ref("");
const logs = ref<Log[]>([]);
let page = 0;
/** telt elke nieuwe zoekopdracht; een te laat antwoord van een oudere wordt genegeerd */
const generation = ref(0);

async function load({ done }: { done: (status: LoadStatus) => void }) {
  const current = generation.value;
  try {
    const zoek = filter.value?.trim();
    const data = await get<ILog[]>("/log", {
      params: { limit: PAGE_SIZE, page, include: ["reservering"], ...(zoek ? { zoek } : {}) },
    });
    if (current !== generation.value) return;
    logs.value.push(...data.map((log) => new Log(log)));
    page++;
    done(data.length < PAGE_SIZE ? "empty" : "ok");
  } catch (error) {
    if (current !== generation.value) return;
    console.error(error);
    done("error");
  }
}

/** opnieuw beginnen na een andere zoekopdracht: de nieuwe v-infinite-scroll laadt zelf */
function restart() {
  logs.value = [];
  page = 0;
  generation.value++;
}

watch(filter, useDebounceFn(restart, 300));

/** de regels per dag, met "Vandaag" en "Gisteren" */
const days = computed(() => {
  const groups: { key: string; title: string; logs: Log[] }[] = [];
  for (const log of logs.value) {
    const key = formatDate(log.created_at, "yyyy-MM-dd");
    const last = groups.at(-1);
    if (last && last.key === key) {
      last.logs.push(log);
    } else {
      groups.push({ key, title: dayTitle(log.created_at), logs: [log] });
    }
  }
  return groups;
});

function dayTitle(date: Date) {
  if (isToday(date)) return "Vandaag";
  if (isYesterday(date)) return "Gisteren";
  return formatDate(date, "EEEE d MMMM yyyy");
}

/** zoektekst letterlijk zoeken (tekens als ( en [ hebben geen speciale betekenis) */
const escapeRegExp = (tekst: string) => tekst.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** tekst veilig in v-html: naam en e-mail vult een bezoeker zelf in */
const escapeHtml = (tekst: string) =>
  tekst.replace(
    /[&<>"']/g,
    (teken) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[teken]!,
  );

function decodeHtml(html: string) {
  const text = document.createElement("textarea");
  text.innerHTML = html;
  return text.value;
}

/** tekst als veilige html, met de zoektreffer vet */
function emphasizeFilter(string: string): SanitizedHTML {
  // eerst decoderen: oudere data kan html-entiteiten bevatten
  const veilig = escapeHtml(decodeHtml(string ?? ""));
  const zoek = filter.value?.trim();
  const html = zoek ? veilig.replace(new RegExp(escapeRegExp(escapeHtml(zoek)), "ig"), "<b>$&</b>") : veilig;
  // al ge-escaped; SanitizedHTML laat daarbovenop alleen <b> toe
  return SanitizedHTML.from(html, { allowedTags: ["b"], allowedAttributes: {} });
}

function link(log: Log) {
  return log.reservering ? { name: "reserveren-id-details", params: { id: log.reservering.id } } : null;
}

function href(log: Log) {
  const target = link(log);
  return target ? router.resolve(target).href : undefined;
}

function goto(log: Log) {
  const target = link(log);
  if (target) router.push(target);
}
</script>

<style lang="scss">
.loglist__search {
  width: 320px;
  max-width: 100%;
}

.loglist {
  padding: 8px 0;
}

.loglist__day + .loglist__day {
  margin-top: 8px;
}

.loglist__day-title {
  padding: 12px 20px 4px;
  margin: 0;
}

/* tijd | wie | bericht | openen */
.loglist__row {
  display: grid;
  grid-template-columns: 48px minmax(0, 2fr) minmax(0, 3fr) 40px;
  align-items: center;
  gap: 16px;
  padding: 6px 20px;
  border-top: 1px solid var(--tt-border);
  font-size: 0.92rem;

  &--link {
    cursor: pointer;

    &:hover {
      background: var(--tt-tint);
    }
  }
}

.loglist__time {
  font-variant-numeric: tabular-nums;
  opacity: 0.7;
}

.loglist__who {
  display: flex;
  flex-direction: column;
  min-width: 0;

  &--gone {
    font-style: italic;
    opacity: 0.6;
  }
}

.loglist__name {
  font-weight: 600;
}

.loglist__email {
  font-size: 0.85rem;
  opacity: 0.7;
  overflow-wrap: anywhere;
}

.loglist__message {
  overflow-wrap: anywhere;
}

.loglist b {
  font-weight: 700;
  background: rgba(var(--v-theme-primary), 0.15);
  border-radius: 3px;
}

.loglist__open {
  display: flex;
  justify-content: flex-end;
}

.loglist__status {
  width: 100%;
  padding: 16px 20px 8px;
  margin: 0;
  font-style: italic;
  opacity: 0.7;

  &--error {
    font-style: normal;
    opacity: 1;
    color: rgb(var(--v-theme-error));
  }
}

// geen eigen schuifbalk: de pagina scrollt (v-infinite-scroll zet overflow aan)
.loglist.v-infinite-scroll {
  overflow: visible;
  display: block;
}

.loglist .v-infinite-scroll__side {
  display: flex;
  justify-content: center;
  padding: 8px 0;

  &:empty {
    display: none;
  }
}

/* mobiel: tijd en wie naast elkaar, het bericht eronder */
@media (max-width: 700px) {
  .loglist__row {
    grid-template-columns: 44px minmax(0, 1fr) 40px;
    gap: 4px 12px;
  }

  .loglist__message {
    grid-column: 2 / 3;
    grid-row: 2;
  }

  .loglist__open {
    grid-column: 3;
    grid-row: 1;
  }
}
</style>
