<template>
  <div v-if="!doorsturen">
    <template v-if="voorstellingen.length > 1">
      <h1 class="overzicht-title">Voorstellingen</h1>
      <VoorstellingList :voorstellingen="voorstellingen" />
    </template>
    <section v-else class="gesloten tt-panel">
      <v-icon icon="mdi-drama-masks" size="48" class="gesloten__icon" />
      <h2>Gesloten</h2>
      <p>Op dit moment zijn er geen voorstellingen waarvoor je kaarten kunt kopen. Kijk binnenkort nog eens.</p>
    </section>
  </div>
</template>
<script setup lang="ts">
import { type IVoorstelling, Voorstelling } from "~/models";

const { get } = useAPI();
const router = useRouter();
const voorstellingen = ref<Voorstelling[]>([]);
const data = await get<IVoorstelling[]>("/voorstelling");

// bij precies één voorstelling meteen door naar die voorstelling
const [enige] = data;
const doorsturen = data.length === 1 && !!enige;
if (enige && doorsturen) {
  router.replace({ name: "voorstelling-id", params: { id: enige.id } });
} else {
  voorstellingen.value = data.map((v) => new Voorstelling(v));
}
</script>

<style lang="scss" scoped>
.overzicht-title {
  font-size: clamp(1.8rem, 3.5vw, 2.4rem);
  font-weight: 700;
  margin-bottom: 24px;
}

.gesloten {
  max-width: 520px;
  margin: 48px auto;
  padding: 40px 32px;
  text-align: center;

  h2 {
    font-size: 1.5rem;
    margin: 12px 0 8px;
  }

  p {
    opacity: 0.8;
    margin: 0;
  }
}

.gesloten__icon {
  color: rgb(var(--v-theme-primary));
  opacity: 0.6;
}
</style>
