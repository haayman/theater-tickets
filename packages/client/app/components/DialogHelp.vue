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
        Hoe werkt het?
      </v-btn>
    </template>
    <v-card class="tt-dialog">
      <v-card-title>Hoe werkt het?</v-card-title>

      <v-card-text>
        <p>
          Je zit niet vast aan je bestelling. Via de link in de bevestigingsmail kun je altijd nog:
        </p>
        <ul>
          <li v-if="datumAanpasbaar">een andere datum kiezen</li>
          <li>kaarten bijkopen</li>
          <li>kaarten annuleren (zie hieronder)</li>
        </ul>

        <h3>Annuleren</h3>
        <p><strong>Tot {{ teruggaveTermijn }} dagen voor de voorstelling</strong> annuleer je gratis, één of meer kaarten. Je krijgt het geld teruggestort.</p>
        <p><strong>Daarna</strong> bieden we de kaarten aan voor doorverkoop. Zodra iemand anders ze koopt, krijg je je geld terug.</p>

        <h3>Hoe annuleer ik?</h3>
        <ul>
          <li>Alles annuleren: klik op <em>Alle kaarten annuleren</em>.</li>
          <li>
            Een deel annuleren: verlaag het aantal kaarten, bijvoorbeeld van 3 naar 2. Het verschil
            wordt teruggestort of te koop aangeboden.
          </li>
        </ul>
      </v-card-text>

      <v-card-actions>
        <v-spacer />
        <v-btn color="primary" variant="flat" @click="dialog = false">Begrepen</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
<script setup lang="ts">
import type { Voorstelling } from "~/models";

const config = useRuntimeConfig();

const teruggaveTermijn = config.public.teruggave_termijn;

const props = defineProps<{
  voorstelling: Voorstelling;
}>();
const dialog = ref(false);
const datumAanpasbaar = computed(() => (props.voorstelling.uitvoeringen?.length || 0) > 1);
</script>
