/**
 * Oudere omschrijvingen zijn gewone tekst met regelovergangen. Een
 * rich-text-editor zou die tot één alinea samenvoegen; zet ze daarom om naar
 * HTML: een lege regel begint een nieuwe alinea, een enkele regelovergang wordt
 * een <br>. Tekst die al HTML is blijft zoals hij is.
 */
export function plainTextToHtml(text: string | null | undefined): string {
  if (!text) return "";
  if (/<[a-z][^>]*>/i.test(text)) return text;

  const escape = (value: string) =>
    value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  return text
    .trim()
    .split(/\n\s*\n/)
    .map((paragraph) => `<p>${escape(paragraph.trim()).replace(/\n/g, "<br>")}</p>`)
    .join("");
}
