<!-- stuurt alleen door -->
<template><div /></template>
<script setup lang="ts">
import type { Voorstelling } from "~/models";

const { get } = useAPI();
const router = useRouter();
const voorstellingen = await get<Voorstelling[]>("/voorstelling");
const [enige] = voorstellingen;
if (voorstellingen.length === 1 && enige) {
  router.replace({ name: "voorstelling-id", params: { id: enige.id } });
} else {
  router.replace({ name: "voorstelling" });
}
</script>
