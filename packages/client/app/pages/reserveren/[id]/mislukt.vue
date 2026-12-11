<template>
  <Details :show-qr="false">
    <template #default="{ reservering }">
      <ResultMessage title="De betaling is mislukt" tone="error">
        <p>{{ texts.notPaid }}</p>

        <template #actions>
          <v-btn color="primary" :to="{ name: 'reserveren-id-betalen', params: { id: reservering.id } }">
            Opnieuw betalen
          </v-btn>
        </template>
      </ResultMessage>
    </template>
  </Details>
</template>

<script setup lang="ts">
const { texts } = useAppConfig();
</script>
