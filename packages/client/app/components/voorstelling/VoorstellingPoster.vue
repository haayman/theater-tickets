<template>
  <img
    ref="image"
    :src="src"
    :alt="alt"
    class="voorstelling-poster"
    :class="`voorstelling-poster--${orientation}`"
    @load="detectOrientation"
  >
</template>

<script setup lang="ts">
/**
 * De poster van een voorstelling: liggend over de volle breedte, staand zo hoog
 * als het scherm toelaat. Of hij liggend of staand is, volgt uit de afmetingen
 * van het plaatje zodra het geladen is.
 */
type Orientation = "portrait" | "landscape";

const { src, alt } = defineProps<{ src: string; alt: string }>();
const orientation = ref<Orientation>("portrait");
const image = useTemplateRef<HTMLImageElement>("image");

function detectOrientation() {
  const element = image.value;
  if (!element?.naturalWidth) return;
  // pas liggend als hij duidelijk breder is dan hoog; vierkant telt als staand
  orientation.value = element.naturalWidth > element.naturalHeight * 1.1 ? "landscape" : "portrait";
}

// een plaatje uit de cache kan al geladen zijn voordat @load luistert
onMounted(() => {
  if (image.value?.complete) detectOrientation();
});
</script>

<style lang="scss">
.voorstelling-poster {
  display: block;
  margin-bottom: 24px;
  border-radius: var(--tt-radius-small);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.18);
}

/* liggend: de volle breedte */
.voorstelling-poster--landscape {
  width: 100%;
  height: auto;
}

/* staand: zo hoog als het scherm toelaat (min de navigatiebalk), nooit afgesneden */
.voorstelling-poster--portrait {
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: calc(100vh - 140px);
}
</style>
