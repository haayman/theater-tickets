# Eén image met alle organisaties (apps/*): de gedeelde API-code en per
# organisatie de client-build, de mailtemplates en theme.json.
#   docker build -t theater-tickets .
# compose kiest met APP welke organisatie start (zie deploy/compose.yaml).
#
# Indeling in de image:
#   /app/node_modules              gedeeld door alle API's (o.a. @theater-tickets/api)
#   /app/apps/<app>/theme.json
#   /app/apps/<app>/api/           dist/, emails/, package.json
#   /app/apps/<app>/client/        de Nuxt-build (.output)
#   /app/deploy/                   compose.yaml, backup.sh en update.sh voor de server

ARG NODE_VERSION=22.22.3

FROM node:${NODE_VERSION}-bookworm-slim AS build
# pnpm uit "packageManager" in package.json; de Node van de image is dezelfde als
# devEngines.runtime in package.json, dus pnpm hoeft er geen te downloaden
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /src

# eerst alleen wat de installatie bepaalt, zodat die laag in de cache blijft
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/api/package.json packages/api/
COPY packages/client/package.json packages/client/
COPY apps/ apps-src/
RUN for dir in apps-src/*/; do \
      app=$(basename "$dir"); \
      mkdir -p "apps/$app/api" "apps/$app/client"; \
      cp "$dir/api/package.json" "apps/$app/api/"; \
      cp "$dir/client/package.json" "apps/$app/client/"; \
    done \
 && rm -rf apps-src \
 && pnpm install --frozen-lockfile

COPY packages/api packages/api
COPY packages/client packages/client
COPY apps apps
RUN pnpm --filter @theater-tickets/api build \
 && pnpm --filter "./apps/*/client" --filter "./apps/*/api" build

# gedeelde node_modules met alleen de productie-dependencies van de API's (die
# zijn voor alle organisaties gelijk; de eerste app is dus genoeg)
RUN first=$(ls apps | head -1) \
 && pnpm --filter "./apps/$first/api" deploy --prod --config.inject-workspace-packages=true /out/shared \
 && mkdir -p /out/app/apps \
 && mv /out/shared/node_modules /out/app/node_modules \
 && for dir in apps/*/; do \
      app=$(basename "$dir"); \
      mkdir -p "/out/app/apps/$app/api"; \
      cp "$dir/theme.json" "/out/app/apps/$app/"; \
      cp "$dir/api/package.json" "/out/app/apps/$app/api/"; \
      cp -r "$dir/api/dist" "/out/app/apps/$app/api/"; \
      if [ -d "$dir/api/emails" ]; then cp -r "$dir/api/emails" "/out/app/apps/$app/api/"; fi; \
      cp -r "$dir/client/.output" "/out/app/apps/$app/client"; \
    done
COPY deploy/compose.yaml deploy/backup.sh deploy/update.sh /out/app/deploy/


FROM node:${NODE_VERSION}-bookworm-slim
# de commit waaruit de image is gebouwd (CI geeft hem mee); update.sh leest hem
ARG REVISION=onbekend
# koppelt de image op ghcr.io aan de repo
LABEL org.opencontainers.image.source=https://github.com/haayman/theater-tickets \
      org.opencontainers.image.revision=${REVISION}
ENV NODE_ENV=production \
    TZ=Europe/Amsterdam \
    # standaardwaarden uit de image, daarna /config van de organisatie (compose koppelt
    # daar de map config/ van de server aan: production.js, local.js)
    NODE_CONFIG_DIR=/app/node_modules/@theater-tickets/api/config:/config \
    SUPPRESS_NO_CONFIG_WARNING=1
# alles van root en alleen-lezen voor de gebruiker "node" die de app draait
COPY --from=build /out/app /app
RUN mkdir /config
USER node
EXPOSE 3000
WORKDIR /app
