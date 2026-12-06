import { useStorage, StorageSerializers } from "@vueuse/core";
import type { LoginBody, LoginResponse } from "~/types/auth";
import { User } from "~/models";

/** één verversing tegelijk, ook als meerdere verzoeken tegelijk een 401 krijgen */
let refreshing: Promise<boolean> | null = null;

const isUnauthorized = (error: unknown) =>
  !!error && typeof error === "object" && "status" in error && error.status === 401;

/**
 * Inloggen en rechten. De API geeft bij inloggen een access-token (een kwartier
 * geldig) en zet een httpOnly-cookie met de sessie. Het token staat alleen in het
 * geheugen, niet in localStorage: een script op de pagina kan het dan niet
 * meenemen. Na herladen of als het verlopen is, haalt refresh() met de cookie een
 * nieuw. De gebruiker (naam, rol) staat wel in localStorage, zodat andere
 * tabbladen meekrijgen dat er is uitgelogd.
 */
export function useAuth() {
  const config = useRuntimeConfig();

  const { base } = config.public.api;

  const userStorage = useStorage<User>("user", null, undefined, {
    serializer: StorageSerializers.object,
    listenToStorageChanges: true,
  });

  const accessToken = useState<string | null>("accessToken", () => null);

  const isAuthenticated = computed(() => userStorage.value);
  const redirectedFrom = ref<string | undefined>();

  function startSession({ token, user }: LoginResponse) {
    accessToken.value = token;
    userStorage.value = user;
  }

  function clearSession() {
    accessToken.value = null;
    userStorage.value = null;
  }

  /**
   * Send login request to server
   */
  async function login(body: LoginBody) {
    try {
      startSession(await $fetch<LoginResponse>(`${base}/auth/`, { method: "POST", body }));
    } catch (error: any) {
      throw new Error(error?.data?.message || error?.message || "Er is een fout opgetreden", {
        cause: error,
      });
    }
  }

  /**
   * Nieuw access-token met de sessie-cookie. Is de sessie verlopen (401), dan is
   * de gebruiker uitgelogd; bij een andere fout (API even weg) blijft hij ingelogd.
   */
  function refresh(): Promise<boolean> {
    refreshing ??= (async () => {
      try {
        startSession(await $fetch<LoginResponse>(`${base}/auth/refresh`, { method: "POST" }));
        return true;
      } catch (error) {
        if (isUnauthorized(error)) clearSession();
        return false;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  /**
   * Uitloggen: de sessie bij de API beëindigen (zonder te wachten) en hier alles vergeten
   */
  function logout() {
    clearSession();
    endSessionAtApi();
  }

  async function endSessionAtApi() {
    try {
      await $fetch(`${base}/auth/logout`, { method: "POST" });
    } catch {
      // niet bereikbaar: de sessie verloopt vanzelf
    }
  }

  /**
   * Creates authorization header to be used with API calls
   */
  function getAuthorizationHeader() {
    // uitgelogd in een ander tabblad: het token hier ook niet meer gebruiken
    if (!accessToken.value || !userStorage.value) return undefined;

    return { authorization: `Bearer ${accessToken.value}` };
  }

  const user = computed(() => (userStorage.value ? new User(userStorage.value) : null));

  const isAdministrator = computed(() => {
    return user.value?.role === "admin";
  });

  const isSpeler = computed(() => {
    return user.value?.role === "speler" || isAdministrator.value;
  });

  const isKassa = computed(() => {
    return user.value?.role === "kassa";
  });


  function isAuthorized(role: string): boolean {
    return !!user.value?.isAuthorised(role);
  }

  return {
    user,
    isAdministrator,
    isSpeler,
    isKassa,
    isAuthenticated,
    redirectedFrom,
    login,
    logout,
    refresh,
    isUnauthorized,
    getAuthorizationHeader,
    isAuthorized,
  };
}
