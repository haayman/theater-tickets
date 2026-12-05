import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";

/**
 * Het thema van de organisatie, uit de map THEME_DIR (in de container /theme):
 * /theme/theme.json en alles uit public/ (logo, favicon, site.css, plaatjes).
 * Andere bestanden in de map (emails/, …) zijn niet bereikbaar.
 */
const CONTENT_TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

export default defineEventHandler(async (event) => {
  const themeDir = resolve(process.env.THEME_DIR || "/theme");
  const path = decodeURIComponent(getRouterParam(event, "path") || "");

  const publicDir = join(themeDir, "public");
  const isThemeJson = path === "theme.json";
  const file = isThemeJson ? join(themeDir, "theme.json") : resolve(publicDir, path);
  // alles behalve theme.json moet binnen public/ blijven (geen ../)
  if (!isThemeJson && !file.startsWith(publicDir + sep)) {
    throw createError({ statusCode: 404 });
  }

  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) throw createError({ statusCode: 404 });

  // de browser vraagt elke keer of het bestand nog klopt (304 als het niet is
  // gewijzigd): een ander of gewijzigd thema is direct zichtbaar
  const lastModified = new Date(Math.floor(info.mtimeMs / 1000) * 1000);
  setResponseHeaders(event, {
    "cache-control": "no-cache",
    "last-modified": lastModified.toUTCString(),
    "x-content-type-options": "nosniff",
  });
  const ifModifiedSince = getRequestHeader(event, "if-modified-since");
  if (ifModifiedSince && new Date(ifModifiedSince) >= lastModified) {
    setResponseStatus(event, 304);
    return null;
  }

  setResponseHeaders(event, {
    "content-type": CONTENT_TYPES[extname(file).toLowerCase()] ?? "application/octet-stream",
    "content-length": info.size,
  });
  return sendStream(event, createReadStream(file));
});
