/** DD/MM/AAAA en UTC: igual en servidor y cliente (sin desajustes de hidratación). */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("es-ES", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}
