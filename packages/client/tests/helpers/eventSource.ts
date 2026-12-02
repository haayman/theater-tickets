/**
 * Nep-EventSource voor de tests: doet wat GET /api/events doet, zonder netwerk.
 * - elke nieuwe verbinding krijgt (na een microtask) "connected";
 * - `send(change)` stuurt een wijziging naar alle open verbindingen; een
 *   wijziging aan een reservering alleen naar verbindingen met
 *   ?reservering=<dat id> (zoals de server);
 * - `reconnect()` laat alle open verbindingen opnieuw "connected" krijgen,
 *   alsof de verbinding even weg was.
 */
import type { ServerChange } from "../../app/composables/useServerChanges";

type Listener = (event: { data: string }) => void;

export class FakeEventSource {
  static open = new Set<FakeEventSource>();

  readonly url: string;
  closed = false;
  private readonly listeners = new Map<string, Listener[]>();

  constructor(url: string) {
    this.url = url;
    FakeEventSource.open.add(this);
    queueMicrotask(() => this.dispatch("connected", ""));
  }

  addEventListener(type: string, listener: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  close() {
    this.closed = true;
    FakeEventSource.open.delete(this);
  }

  dispatch(type: string, data: string) {
    if (this.closed) return;
    for (const listener of this.listeners.get(type) ?? []) listener({ data });
  }

  /** de reservering die deze verbinding volgt (uit ?reservering=) */
  get reservering() {
    return new URL(this.url, "http://localhost").searchParams.get("reservering");
  }
}

export interface FakeServerEvents {
  /** de open verbindingen */
  readonly open: Set<FakeEventSource>;
  send(change: ServerChange): void;
  reconnect(): void;
}

/** vervang EventSource door de nep-versie en geef de bediening terug */
export function fakeServerEvents(): FakeServerEvents {
  FakeEventSource.open.clear();
  vi.stubGlobal("EventSource", FakeEventSource);
  return {
    open: FakeEventSource.open,
    send(change) {
      for (const source of [...FakeEventSource.open]) {
        if (change.type === "reservering" && source.reservering !== change.id) continue;
        source.dispatch(change.type, JSON.stringify(change));
      }
    },
    reconnect() {
      for (const source of [...FakeEventSource.open]) source.dispatch("connected", "");
    },
  };
}
