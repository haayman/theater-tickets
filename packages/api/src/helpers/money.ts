/** een bedrag in het Nederlands: "€ 20,00", met een vaste spatie zodat € en het bedrag bij elkaar blijven */
const euro = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });

export const formatMoney = (amount: number) => euro.format(amount);
