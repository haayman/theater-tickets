<template>
  <div>
    <PageHeader title="Reserveringen" subtitle="Kies een uitvoering om alleen die reserveringen te zien." />

    <BeheerUitvoeringenList
      v-if="uitvoeringen.length"
      :uitvoeringen="uitvoeringen"
      :uitvoering-id="uitvoeringId"
      @refresh="fetch()"
    />

    <BeheerReserveringenList
      :loading="loading"
      :reserveringen="gereserveerd"
      :uitvoering-id="uitvoeringId"
      @refresh="fetch()"
    >
      Gereserveerd
    </BeheerReserveringenList>

    <BeheerReserveringenList
      v-if="wachtlijst.length"
      :loading="loading"
      :reserveringen="wachtlijst"
      :uitvoering-id="uitvoeringId"
    >
      Wachtlijst
    </BeheerReserveringenList>

    <p v-if="!loading && !reserveringen.length" class="reserveringen-leeg">Nog geen reserveringen.</p>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { useDebounceFn } from "@vueuse/core";
import type { IUitvoering } from "@/models/Uitvoering";
import { Uitvoering } from "@/models/Uitvoering";
import type { IReservering } from "@/models/Reservering";
import { Reservering } from "@/models/Reservering";

const uitvoeringId = ref<number | null>(null);
const loading = ref(false);
const uitvoeringen = ref<Uitvoering[]>([]);
const reserveringen = ref<Reservering[]>([]);
const { get } = useAPI();

const gereserveerd = computed(() => reserveringen.value.filter((r) => !r.wachtlijst));
const wachtlijst = computed(() => reserveringen.value.filter((r) => r.wachtlijst));

async function fetch(setLoading = false) {
  loading.value = setLoading;
  const params: any = {
    params: {
      include: ["tickets", "payments"],
      order: "-created_at",
    },
  };
  if (uitvoeringId.value) {
    params.params.uitvoering_id = uitvoeringId.value;
    params.params.order = "naam";
  }
  const reserveringenData = await get<IReservering[]>("/reservering", params);
  reserveringen.value = reserveringenData?.map((r) => new Reservering(r)) || [];

  const data = await get<IUitvoering[]>("/uitvoering", {
    params: {
      include: ["voorstelling"],
    },
  });
  uitvoeringen.value = data?.map((u) => new Uitvoering(u)) || [];

  loading.value = false;
}

// bijwerken zodra de server een wijziging meldt (elke reservering hoort bij een
// uitvoering), en na een onderbreking van de verbinding. Eén actie geeft vaak
// meerdere meldingen kort na elkaar: wacht tot het 300 ms stil is, dan één keer.
const refresh = useDebounceFn(() => fetch(false), 300); // geen spinner
useServerChanges().listen({
  onChange(change) {
    if (change.type === "uitvoering") refresh();
  },
  onConnect(reconnected) {
    if (reconnected) refresh();
  },
});

const route = useRoute();

// immediate: haalt ook bij het openen op, meteen met het juiste filter
watch(
  () => route.query.uitvoering_id,
  (uitvoering_id) => {
    uitvoeringId.value = uitvoering_id ? +uitvoering_id : null;
    fetch();
  },
  {
    immediate: true,
  },
);
</script>

<style scoped>
.reserveringen-leeg {
  padding: 32px;
  text-align: center;
  opacity: 0.7;
}
</style>
