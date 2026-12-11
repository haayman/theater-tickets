<template>
  <Details>
    <template #default="{ reservering }">
      <ResultMessage :title="texts.paidTitle">
        <p>
          {{ texts.paidMail }} <strong>{{ reservering.email }}</strong>.
        </p>

        <template #actions>
          <span>Niet ontvangen?</span>
          <v-btn variant="tonal" prepend-icon="mdi-email-outline" @click="resend(reservering.id)">
            Opnieuw versturen
          </v-btn>
        </template>
      </ResultMessage>
    </template>
  </Details>
</template>

<script setup lang="ts">
const { get } = useAPI();
const { texts } = useAppConfig();
const router = useRouter();

async function resend(id: string | null) {
  if (!id) return;
  await get(`/reservering/${id}/resend`);
  router.push({ name: "reserveren-id-done", params: { id } });
}
</script>
