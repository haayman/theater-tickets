declare module "localtunnel" {
  import type { EventEmitter } from "node:events";

  interface Tunnel extends EventEmitter {
    url: string;
    close(): void;
  }

  export default function localtunnel(options: { port: number; subdomain?: string }): Promise<Tunnel>;
}
