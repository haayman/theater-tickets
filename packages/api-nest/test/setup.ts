import "reflect-metadata";

process.env.NODE_ENV = "test";
// node-config: gedeelde defaults + testconfig uit dit package
process.env.NODE_CONFIG_DIR = new URL("../config", import.meta.url).pathname;
