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
        <p>Plaats je bestelling, geef aan of je deze wilt ophalen of laten bezorgen en betaal direct online.</p>

        <h3>Ophalen</h3>
        <p>
          Je kunt je bestelling<template v-if="afhaaldag"> op <strong>{{ afhaaldag }}</strong></template>
          {{ pickupTime }} ophalen<template
            v-if="voorstelling.locatie"
          >
            bij:</template
          ><template v-else>.</template>
        </p>
        <!-- eslint-disable-next-line vue/no-v-html -- SanitizedHTML -->
        <div v-if="voorstelling.locatie" class="locatie" v-html="voorstelling.locatieHtml" />
        <p>Je ontvangt per mail een bevestiging van je bestelling. Neem deze mee als je je bestelling komt ophalen!</p>

        <template v-if="bezorging">
          <h3>Bezorgen</h3>
          <p>
            Kies je voor bezorging aan huis, dan leveren we de oliebollen<template v-if="afhaaldag">
              op <strong>{{ afhaaldag }}</strong></template
            >
            {{ deliveryTime }} bij jou thuis. Bezorgkosten {{ formatMoney(bezorging.prijs) }} per bestelling.
          </p>
          <p>Niet thuis? Dan plaatsen we je bestelling bij de voordeur.</p>
          <p><strong>Bezorging is alleen in het dorp Diepenveen mogelijk!</strong></p>
        </template>

        <h3>Wijzigen</h3>
        <p>Via de link in de bevestigingsmail kun je je bestelling nog aanpassen of annuleren.</p>
      </v-card-text>

      <v-card-actions>
        <v-spacer />
        <v-btn color="primary" variant="flat" @click="dialog = false">Begrepen</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { deliveryTime, pickupTime } from "../utils/times";
import type { Voorstelling } from "~/models";

/**
 * "Hoe werkt het?" voor de oliebollenactie, in plaats van die van
 * packages/client (over kaarten en annuleren). Datum en ophaalplek uit het
 * beheer: de (enige) uitvoering en de locatie van de voorstelling; de tijden
 * staan vast (utils/times.ts).
 */
const props = defineProps<{
  voorstelling: Voorstelling;
}>();
const dialog = ref(false);

/** bv. "zaterdag 21 februari" */
const afhaaldag = computed(() => {
  const uitvoering = props.voorstelling.uitvoeringen?.[0];
  return uitvoering ? formatDate(uitvoering.aanvang, "EEEE d MMMM") : "";
});

const bezorging = computed(() => props.voorstelling.prijzen?.find((prijs) => /bezorg/i.test(prijs.description)));
</script>

<style scoped>
.locatie {
  margin-bottom: 16px;
}
</style>
