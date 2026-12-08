import { $fetch, type FetchOptions } from "ofetch";
import { ApiUnreachableError, isHtmlPage } from "~/utils/apiError";

type RestMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** html: het antwoord is bewust een HTML-pagina (het voorbeeld van een mail) */
type ApiOptions = FetchOptions<"json"> & { html?: boolean };

export function useAPI() {
  const { getAuthorizationHeader, isAuthenticated, isUnauthorized, refresh } = useAuth();
  const config = useRuntimeConfig();
  const url = config.public.api.base;

  async function send<T>(path: string, method: RestMethod, options: ApiOptions = {}) {
    const { html = false, ...fetchOptions } = options;
    const headers = getAuthorizationHeader();
    const result = await $fetch<T>(`${url}${path}`, {
      method,
      headers,
      ...fetchOptions,
    });
    // een onverwachte HTML-pagina komt niet van de API (zie utils/apiError)
    if (!html && isHtmlPage(result)) throw new ApiUnreachableError();
    return result;
  }

  /**
   * Een verzoek aan de API. Bij een 401 van een ingelogde gebruiker is het
   * access-token waarschijnlijk verlopen: één keer verversen en opnieuw proberen.
   * Lukt verversen niet omdat de sessie voorbij is, dan is de gebruiker uitgelogd.
   */
  async function fetch<T>(path: string, method: RestMethod, options?: ApiOptions) {
    try {
      return await send<T>(path, method, options);
    } catch (error) {
      if (!isUnauthorized(error) || !isAuthenticated.value || !(await refresh())) throw error;
      return await send<T>(path, method, options);
    }
  }

  function post<T>(path: string, data: Record<string, unknown>, options?: ApiOptions) {
    return fetch<T>(path, "POST", { body: data, ...options });
  }

  function put<T>(path: string, data: Record<string, unknown>, options?: ApiOptions) {
    return fetch<T>(path, "PUT", { body: data, ...options });
  }

  function del<T>(path: string) {
    return fetch<T>(path, "DELETE");
  }

  function get<T>(path: string, options?: ApiOptions) {
    return fetch<T>(path, "GET", {
      ...options,
      // onRequest({ request, options }) {
      //   // console.log({ request, options });
      //   options.query = options.query || {};
      // },
    });
  }

  return {
    post,
    put,
    get,
    del,
    fetch,
  };
}
