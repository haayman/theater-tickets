import { onScopeDispose } from "vue";

/** een wijziging zoals de API die meldt (GET /api/events); alleen ids */
export type ServerChange =
  | { type: "uitvoering"; id: number }
  | { type: "voorstelling"; id: number }
  | { type: "reservering"; id: string };

export interface ServerChangesOptions {
  /** ook de wijzigingen aan deze reservering (het id is de toegangssleutel, de server stuurt ze alleen dan) */
  reservering?: string;
  /** bij elke wijziging */
  onChange: (change: ServerChange) => void;
  /**
   * Bij elke verbinding met de server. `reconnected` is waar na een onderbreking:
   * tussendoor kunnen wijzigingen gemist zijn, dus haal dan opnieuw op.
   */
  onConnect?: (reconnected: boolean) => void;
}

const CHANGE_TYPES = ["uitvoering", "voorstelling", "reservering"] as const;

/**
 * Wijzigingen van de server ontvangen via Server-Sent Events, in plaats van te
 * pollen. Roep aan in `setup`; `listen()` kan ook later (bv. na versturen).
 * Alle verbindingen sluiten vanzelf als het component verdwijnt.
 *
 * De browser (EventSource) houdt één HTTP-verzoek open en verbindt zelf
 * opnieuw als de verbinding wegvalt; de server begint elke verbinding met
 * "connected" en stuurt per wijziging een bericht met het type als naam.
 */
export function useServerChanges() {
  // in setup ophalen: useRuntimeConfig werkt niet meer na een await
  const {
    public: { api },
  } = useRuntimeConfig();
  const stops = new Set<() => void>();

  function listen({ reservering, onChange, onConnect }: ServerChangesOptions): () => void {
    // op de server (SSR) bestaat EventSource niet
    if (typeof EventSource === "undefined") return () => {};

    const query = reservering ? `?reservering=${encodeURIComponent(reservering)}` : "";
    const source = new EventSource(`${api.base}/events${query}`);

    let connectedBefore = false;
    source.addEventListener("connected", () => {
      onConnect?.(connectedBefore);
      connectedBefore = true;
    });
    for (const type of CHANGE_TYPES) {
      source.addEventListener(type, (event) => onChange(JSON.parse((event as MessageEvent).data)));
    }

    const stop = () => {
      source.close();
      stops.delete(stop);
    };
    stops.add(stop);
    return stop;
  }

  onScopeDispose(() => {
    for (const stop of [...stops]) stop();
  });

  return { listen };
}
