<template>
  <ResultMessage title="Bestelling niet gevonden" tone="warning">
    <p>Deze bestelling bestaat niet (meer). Misschien is hij geannuleerd?</p>

    <template #actions>
      <v-btn color="primary" variant="tonal" to="/">Naar de voorstellingen</v-btn>
    </template>
  </ResultMessage>
</template>
