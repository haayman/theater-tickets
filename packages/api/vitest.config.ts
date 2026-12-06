import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    root: "./",
    include: ["test/**/*.test.ts"],
    // schema via de migraties (één keer), daarna per bestand de mocks
    globalSetup: ["./test/global-setup.ts"],
    setupFiles: ["./test/setup.ts"],
    // de tests delen één database: niet parallel draaien
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      // alleen declaraties en het opstarten (tests starten de app zelf; tunnel alleen in ontwikkeling)
      exclude: ["**/*.d.ts", "src/main.ts", "src/server.ts", "src/logging.ts", "src/tunnel.ts"],
      reporter: ["text", "html", "json-summary"],
      // ondergrens (stand 2026-12-05: 95/85/96/95); verhoog hem als de dekking stijgt
      thresholds: { statements: 92, branches: 82, functions: 94, lines: 92 },
    },
  },
  plugins: [
    // swc i.p.v. esbuild: NestJS en MikroORM hebben decorator-metadata nodig
    swc.vite({
      module: { type: "es6" },
      jsc: {
        parser: { syntax: "typescript", decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
      },
    }),
  ],
});
