<template>
  <Details>
    <template #default="{ reservering }">
      <ResultMessage v-if="reservering.wachtlijst" title="Je staat op de wachtlijst" tone="info">
        <p>
          Bedankt voor je bestelling. Je krijgt een bevestiging per mail op
          <strong>{{ reservering.email }}</strong>.
        </p>
        <p>Zodra er genoeg plaatsen vrijkomen, krijg je een mail. Pas dan hoef je te betalen.</p>
      </ResultMessage>

      <ResultMessage v-else title="Bestelling geslaagd">
        <p>
          {{ texts.sentByMail }}
          <strong>{{ reservering.email }}</strong>.
        </p>
      </ResultMessage>
    </template>
  </Details>
</template>

<script setup lang="ts">
const { texts } = useAppConfig();
</script>
