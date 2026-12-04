<template>
  <Details :show-qr="false">
    <template #default="{ reservering }">
      <ResultMessage title="De betaling is mislukt" tone="error">
        <p>Je kaarten zijn nog niet betaald. Probeer het nog een keer.</p>

        <template #actions>
          <v-btn color="primary" :to="{ name: 'reserveren-id-betalen', params: { id: reservering.id } }">
            Opnieuw betalen
          </v-btn>
        </template>
      </ResultMessage>
    </template>
  </Details>
</template>
