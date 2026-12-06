import type { RouteLocationNormalizedLoaded } from "vue-router";

/** middleware die een ingelogde gebruiker vereist (zie app/middleware) */
const LOGIN_MIDDLEWARE = ["auth", "admin"];

function requiresLogin(route: RouteLocationNormalizedLoaded) {
  return route.matched.some((record) => {
    const middleware = record.meta.middleware;
    const names = Array.isArray(middleware) ? middleware : [middleware];
    return names.some((name) => typeof name === "string" && LOGIN_MIDDLEWARE.includes(name));
  });
}

/**
 * Route-middleware draait alleen bij navigeren. Wie uitlogt (zelf, na een 401
 * of in een ander tabblad) op een pagina die inloggen vereist, gaat daarom
 * hier naar de startpagina.
 */
export default defineNuxtPlugin(() => {
  const { user } = useAuth();
  const router = useRouter();

  watch(user, (current, previous) => {
    if (previous && !current && requiresLogin(router.currentRoute.value)) {
      navigateTo("/");
    }
  });
});
