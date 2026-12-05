<template>
  <nav>
    <v-app-bar app flat class="tt-navbar" height="72">
      <div class="tt-navbar__inner">
        <v-app-bar-nav-icon v-if="user && $vuetify.display.mobile" @click="drawer = !drawer" />
        <!-- zonder logo geen (lege) link -->
        <nuxt-link v-if="logoUrl" :to="{ name: 'index' }" class="tt-navbar__logo">
          <img :src="logoUrl" :alt="site.name || 'Voorstellingen'" >
        </nuxt-link>

        <template v-if="!(user && $vuetify.display.mobile)">
          <template v-for="(link, index) in links" :key="link.title">
            <!-- scheiding tussen het dagelijkse werk en het beheer -->
            <span v-if="link.admin && !links[index - 1]?.admin" class="tt-navbar__divider" />
            <v-btn :to="{ path: link.link }" variant="text" class="tt-navbar__link">
              {{ link.title }}
            </v-btn>
          </template>
        </template>

        <v-spacer />

        <template v-if="user">
          <span class="tt-navbar__user">
            <v-icon size="small">mdi-account-circle-outline</v-icon>
            {{ userName }}
          </span>
          <v-btn variant="text" class="tt-navbar__link" @click="logout">Uitloggen</v-btn>
        </template>

        <v-btn v-else :to="{ name: 'login' }" variant="outlined" class="tt-navbar__login">leden login</v-btn>
      </div>
    </v-app-bar>

    <v-navigation-drawer v-if="user && $vuetify.display.mobile" v-model="drawer" app>
      <v-list>
        <v-list-item v-for="link in links" :key="link.title" :to="{ path: link.link }">
          <v-list-item-title>{{ link.title }}</v-list-item-title>
        </v-list-item>
        <v-divider class="my-2" />
        <v-list-item prepend-icon="mdi-logout" @click="logout">
          <v-list-item-title>Uitloggen ({{ userName }})</v-list-item-title>
        </v-list-item>
      </v-list>
    </v-navigation-drawer>
  </nav>
</template>

<script setup lang="ts">
import { themeUrl } from "~/utils/siteTheme";

const site = useSiteTheme();
const logoUrl = computed(() => site.value.logo && themeUrl(site.value.logo));

const { user, isAdministrator, logout } = useAuth();

const userName = computed(() => {
  return user.value?.name || "";
});

const drawer = ref(false);

interface NavLink {
  title: string;
  link: string;
  /** alleen voor beheerders (apart gegroepeerd) */
  admin?: boolean;
}

const links = computed(() => {
  const links: NavLink[] = [];

  // bezoekers komen via de website op de juiste voorstelling; alleen leden
  // (bv. aan de kassa) hebben een link naar het overzicht nodig
  if (user.value) {
    links.push(
      { title: "Bestellen", link: "/voorstelling" },
      { title: "Reserveringen", link: "/beheer/reserveringen" },
      { title: "Logs", link: "/beheer/logs" },
    );
  }

  if (isAdministrator.value) {
    links.push(
      { title: "Voorstellingen", link: "/beheer/voorstelling/", admin: true },
      { title: "Gebruikers", link: "/beheer/gebruiker", admin: true },
      { title: "E-mail", link: "/beheer/mail", admin: true },
      { title: "Queues", link: "/beheer/queues", admin: true },
    );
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

.tt-navbar__divider {
  width: 1px;
  height: 24px;
  margin: 0 8px;
  background: var(--tt-border);
}

.tt-navbar__user {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.9rem;
  opacity: 0.7;
  margin-right: 4px;
}

.tt-navbar__login.v-btn {
  border-color: var(--tt-border);
}
</style>
