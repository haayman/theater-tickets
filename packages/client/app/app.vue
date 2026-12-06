<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>

<script setup lang="ts">
/**
 * Centrale foutafhandeling: een fout die een pagina niet zelf afvangt, bijvoorbeeld
 * omdat de API niet bereikbaar is, wordt een melding in plaats van een lege pagina
 * of de foutpagina van Nuxt.
 */
import { parseError } from "~/utils/parseError";

const ERROR_TIMEOUT = 15000;

// een fout tijdens het laden van een pagina komt voordat de layout (met de
// melding) er staat: pas melden als de pagina klaar is
let pageReady = false;
const pending: unknown[] = [];

function notify(error: unknown) {
  useNotifyBus.emit({ message: parseError(error), type: "error", timeout: ERROR_TIMEOUT });
}

const nuxtApp = useNuxtApp();
nuxtApp.hook("page:start", () => {
  pageReady = false;
});
nuxtApp.hook("page:finish", () => {
  pageReady = true;
  pending.splice(0).forEach(notify);
});

onErrorCaptured((error) => {
  console.error(error);
  if (pageReady) notify(error);
  else pending.push(error);
  return false;
});
</script>
