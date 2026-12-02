<template>
  <nav>
    <v-app-bar app flat class="tt-navbar" height="72">
      <div class="tt-navbar__inner">
        <v-app-bar-nav-icon v-if="user && $vuetify.display.mobile" @click="drawer = !drawer" />
        <nuxt-link :to="{ name: 'index' }" class="tt-navbar__logo">
          <img v-if="config.public.logo" :src="config.public.logo" alt="logo" >
        </nuxt-link>

        <template v-if="!(user && $vuetify.display.mobile)">
          <v-btn
            v-for="link in links"
            :key="link.title"
            :to="{ path: link.link }"
            variant="text"
            class="tt-navbar__link"
          >
            {{ link.title }}
          </v-btn>
        </template>

        <v-spacer />

        <v-btn v-if="user" variant="text" class="tt-navbar__link" @click="logout">
          log uit {{ userName }}
        </v-btn>

        <v-btn v-else :to="{ name: 'login' }" variant="outlined" class="tt-navbar__login">leden login</v-btn>
      </div>
    </v-app-bar>

    <v-navigation-drawer v-if="user && $vuetify.display.mobile" v-model="drawer" app>
      <v-list>
        <v-list-item v-for="link in links" :key="link.title" :to="{ path: link.link }">
          <v-list-item-title>{{ link.title }}</v-list-item-title>
        </v-list-item>
        <v-list-item @click="logout">
          <v-list-item-title>log uit {{ userName }}</v-list-item-title>
        </v-list-item>
      </v-list>
    </v-navigation-drawer>
  </nav>
</template>

<script setup lang="ts">
const config = useRuntimeConfig();

const { user, isAdministrator, logout } = useAuth();

const userName = computed(() => {
  return user.value?.name || "";
});

const drawer = ref(false);

const links = computed(() => {
  const links: { title: string; link: string }[] = [];

  // bezoekers komen via de website op de juiste voorstelling; alleen leden
  // (bv. aan de kassa) hebben een link naar het overzicht nodig
  if (user.value) {
    links.push({
      title: "bestellen",
      link: "/voorstelling",
    });
    links.push({
      title: "reserveringen",
      link: "/beheer/reserveringen",
    });
    links.push({
      title: "logs",
      link: "/beheer/logs",
    });
  }

  if (isAdministrator.value) {
    links.push({
      title: "voorstelling",
      link: "/beheer/voorstelling/",
    });
    links.push({
      title: "gebruikers",
      link: "/beheer/gebruiker",
    });
    links.push({
      title: "e-mail",
      link: "/beheer/mail",
    });
    links.push({
      title: "queues",
      link: "/beheer/queues",
    });
  }

  return links;
});
</script>

<style lang="scss">
.tt-navbar.v-app-bar {
  background: rgb(var(--v-theme-surface));
  border-bottom: 1px solid var(--tt-border);

  .v-toolbar__content {
    justify-content: center;
  }
}

.tt-navbar__inner {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  max-width: var(--tt-page-width);
  padding: 0 12px;
}

.tt-navbar__logo {
  display: flex;
  align-items: center;
  height: 48px;
  margin-right: 16px;

  img {
    height: 100%;
    width: auto;
  }
}

.tt-navbar__link.v-btn {
  font-weight: 500;
  opacity: 0.85;

  // actieve pagina: een zachte tint van de huisstijlkleur
  &.v-btn--active {
    opacity: 1;
    color: rgb(var(--v-theme-primary)) !important;

    .v-btn__overlay {
      background: rgb(var(--v-theme-primary));
      opacity: 0.1;
    }
  }
}

.tt-navbar__login.v-btn {
  border-color: var(--tt-border);
}
</style>
