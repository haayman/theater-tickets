# Eén image voor alle organisaties: de API en de site, zonder thema of instellingen.
# Per organisatie koppelt compose het thema aan /theme en de instellingen aan
# /config (zie README.md).
#   docker build -t theater-tickets .
#
# Indeling in de image:
#   /app/api       de API (dist/, mailtemplates, standaardconfig, node_modules)
#   /app/client    de site (Nuxt-build)
# Standaard start de API; de site met: node /app/client/server/index.mjs

ARG NODE_VERSION=24.23.0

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
RUN pnpm install --frozen-lockfile

COPY packages/api packages/api
COPY packages/client packages/client
RUN pnpm --filter @theater-tickets/api build \
 && pnpm --filter @theater-tickets/client build

# de API met alleen de productie-dependencies; de site heeft er geen nodig
RUN pnpm --filter @theater-tickets/api deploy --prod --config.inject-workspace-packages=true /out/app/api \
 && cp -r packages/client/.output /out/app/client


FROM node:${NODE_VERSION}-bookworm-slim
# de commit waaruit de image is gebouwd (CI geeft hem mee)
ARG REVISION=onbekend
# koppelt de image op ghcr.io aan de repo
LABEL org.opencontainers.image.source=https://github.com/haayman/theater-tickets \
      org.opencontainers.image.revision=${REVISION}
ENV NODE_ENV=production \
    TZ=Europe/Amsterdam \
    # thema van de organisatie (theme.json, public/, emails/)
    THEME_DIR=/theme \
    # standaardwaarden uit de image, daarna production.js en local.js uit /config
    NODE_CONFIG_DIR=/app/api/config:/config \
    SUPPRESS_NO_CONFIG_WARNING=1
# alles van root en alleen-lezen voor de gebruiker "node" die de app draait
COPY --from=build /out/app /app
# beveiligingsupdates van Debian die nog niet in de Node-image zitten; npm,
# corepack en yarn eruit: de app draait zonder, en wat er niet is, kan niet
# kwetsbaar zijn (Trivy)
RUN apt-get update \
 && apt-get upgrade -y --no-install-recommends \
 && rm -rf /var/lib/apt/lists/* \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn-* \
 && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg \
 && mkdir /config /theme
USER node
EXPOSE 3000
WORKDIR /app
CMD ["node", "/app/api/dist/server.js"]
