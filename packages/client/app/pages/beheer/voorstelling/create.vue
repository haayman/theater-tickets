<template>
  <BeheerVoorstellingEdit :voorstelling="voorstelling" />
</template>

<script setup lang="ts">
import { Voorstelling } from "~/models/Voorstelling";

// een nieuwe voorstelling is meteen actief (te bestellen zodra er uitvoeringen zijn)
const voorstelling = ref(new Voorstelling({ active: true }));
</script>
