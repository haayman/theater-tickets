<!-- vraagt een (nieuwe) betaling aan en stuurt door naar Mollie -->
<template><div /></template>

<script setup lang="ts">
const { post } = useAPI();
const router = useRouter();
const route = useRoute();

onMounted(async () => {
  const id = route.params.id as string;
  try {
    const { paymentUrl } = await post<{ paymentUrl?: string }>(`/reservering/${id}/newPayment`, {});
    if (paymentUrl) {
      // replace: deze doorstuurpagina niet in de geschiedenis, anders stuurt
      // "terug" vanuit Mollie meteen weer naar Mollie
      await navigateTo(paymentUrl, { external: true, replace: true });
    } else {
      router.push({ name: "reserveren-id-betaald", params: { id } });
    }
  } catch (e) {
    console.error(e);
    router.replace({ name: "not-found", params: route.params });
  }
});
</script>
