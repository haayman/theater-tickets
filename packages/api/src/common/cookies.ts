import config from "config";

/** alleen via https als de site via https bereikbaar is (niet bij localhost tijdens ontwikkelen) */
export const secureCookies = () => config.get<string>("server.url").startsWith("https://");
