<template>
  <v-dialog v-model="dialog" max-width="560px" scrollable>
    <template #activator>
      <v-btn
        variant="text"
        size="small"
        prepend-icon="mdi-help-circle-outline"
        class="help-link"
        @click.stop="dialog = true"
      >
        Hoe werkt de wachtlijst?
      </v-btn>
    </template>
    <v-card class="tt-dialog">
      <v-card-title>Hoe werkt de wachtlijst?</v-card-title>

      <v-card-text>
        <p>
          Je komt op de wachtlijst als er voor de voorstelling die je wilt zien niet genoeg plaatsen
          meer zijn.
        </p>

        <p>
          Wijzigt iemand anders de reservering, waardoor er alsnog genoeg plaatsen vrijkomen? Dan
          krijg je daarvan automatisch bericht en wordt je reservering definitief. Pas dan hoef je te
          betalen.
        </p>

        <p>
          Je bent pas aan de beurt als het aantal kaarten dat je wilt vrijkomt. Heb je bijvoorbeeld 8
          kaarten besteld en komen er 2 vrij, dan gaan mensen die 2 of minder kaarten besteld hebben
          voor.
        </p>

        <p>
          Annuleren er niet genoeg mensen, dan kun je naar de voorstelling komen en hopen dat er
          iemand niet komt opdagen. De plaatsen die over zijn gaan dan naar de mensen op de
          wachtlijst, in de volgorde van de lijst.
        </p>
      </v-card-text>

      <v-card-actions>
        <v-spacer />
        <v-btn color="primary" variant="flat" @click="dialog = false">Begrepen</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
<script setup lang="ts">
const dialog = ref(false);
</script>
