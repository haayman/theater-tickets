<template>
  <header class="page-header">
    <div class="page-header__titles">
      <h1>{{ title }}</h1>
      <p v-if="subtitle" class="page-header__subtitle noprint">{{ subtitle }}</p>
    </div>
    <div v-if="$slots.default" class="page-header__actions noprint">
      <slot />
    </div>
  </header>
</template>

<script setup lang="ts">
/** kop van een (beheer)pagina: titel, eventueel een regel uitleg, en acties rechts */
defineProps<{
  title: string;
  subtitle?: string;
}>();
</script>

<style lang="scss">
.page-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px 24px;
  margin-bottom: 24px;

  h1 {
    font-size: clamp(1.6rem, 3vw, 2rem);
    font-weight: 700;
    margin: 0;
  }
}

.page-header__subtitle {
  margin: 4px 0 0;
  opacity: 0.7;
}

.page-header__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
</style>
