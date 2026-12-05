const instance_var = "INSTANCE_ID"; // Fixes node-config issue
const env = {
  NODE_ENV: "production",
  API_HOST: "http://localhost",
  API_PORT: "3009",
};

module.exports = {
  apps: [
    {
      name: "plusleo-api-prod",
      script: "./dist/server.js",
      cwd: "./api",
      instance_var,
      env: {
        ...env,
        PORT: "3009",
        NODE_CONFIG_DIR: "../../../packages/api/config:./config",
      },
      watch: false,
    },
    {
      name: "plusleo-client-prod",
      script: "./.output/server/index.mjs",
      cwd: "./client",
      instance_var,
      env: {
        ...env,
        PORT: "4004",
        LOG_LEVEL: "debug",
        // runtimeConfig wordt bij de build ingebakken; hier overschrijven voor productie
        NUXT_API_BASE_URL: "http://localhost:3009",
      },
    },
  ],
};
