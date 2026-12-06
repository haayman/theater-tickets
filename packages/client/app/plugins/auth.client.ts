/**
 * Het access-token staat alleen in het geheugen (zie useAuth). Wie ingelogd was,
 * krijgt na het (her)laden van de site met de sessie-cookie een nieuw, voordat de
 * pagina's iets aan de API vragen. Is de sessie voorbij, dan is hij uitgelogd en
 * stuurt de route-middleware hem van een beveiligde pagina af.
 */
export default defineNuxtPlugin(async () => {
  // van vóór de sessies: het token stond in localStorage
  localStorage.removeItem("accessToken");

  const { isAuthenticated, refresh } = useAuth();
  if (isAuthenticated.value) {
    await refresh();
  }
});
