<template>
  <v-app>
    <NavBar />

    <v-main>
      <v-container class="tt-page">
        <slot />
      </v-container>
      <NotifcationRenderer />
    </v-main>
  </v-app>
</template>

<style>
.layout-enter-active,
.layout-leave-active {
  transition: opacity 0.3s;
}

.layout-enter,
.layout-leave-to {
  opacity: 0;
}

.v-main .tt-page {
  max-width: var(--tt-page-width);
  padding-top: 32px;
  padding-bottom: 64px;
}

@media (max-width: 600px) {
  .v-main .tt-page {
    padding-top: 16px;
  }
}
</style>
