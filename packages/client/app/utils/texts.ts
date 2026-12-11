/**
 * Teksten op de site die per organisatie kunnen verschillen. Een Nuxt-laag
 * (bv. packages/client-oliebollen) overschrijft ze in zijn eigen app.config.ts
 * onder `texts`; wat de laag niet noemt, blijft zoals hier.
 */
export const defaultTexts = {
  /** kop van de bestelpagina bij een nieuwe bestelling */
  orderTitle: "Kaarten bestellen",
  /** knop op de bestelpagina om een bestaande bestelling te annuleren */
  cancelAll: "Alle kaarten annuleren",
  /** gevolgd door " op <datum>" */
  collectedOne: "Deze kaart is al ingenomen",
  collectedMany: "Deze kaarten zijn al ingenomen",
  /** kopjes in de details van een bestelling */
  voorstellingLabel: "Voorstelling",
  ticketsLabel: "Kaarten",
  /** titel van de details voor een bezoeker */
  yourTickets: "Je kaarten",
  /** aantal bij de kassa: "1 kaart", "2 kaarten" */
  ticketOne: "kaart",
  ticketMany: "kaarten",
  /** na bestellen, gevolgd door het e-mailadres */
  sentByMail: "Bedankt voor je bestelling. Je kaarten komen per mail naar",
  paidTitle: "Je kaarten zijn betaald",
  /** gevolgd door het e-mailadres */
  paidMail: "Er is een mail met de kaarten verstuurd naar",
  notPaid: "Je kaarten zijn nog niet betaald. Probeer het nog een keer.",
  /** bij de QR-code in de details */
  qrTitle: "Toegangsbewijs",
  qrHint: "Laat deze code zien bij de ingang, op je telefoon of geprint.",
};

export type Texts = typeof defaultTexts;
