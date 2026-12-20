/**
 * Só aceita voltar para uma página deste mesmo site depois do login (evita open redirect).
 * Compara a origem já resolvida: "/\\site-malicioso" e "//site-malicioso" viram outra origem e são recusados.
 */
export function destinoSeguro(destino: string | null, origem: string): string | null {
  if (!destino || !destino.startsWith("/")) return null;
  const url = new URL(destino, origem);
  return url.origin === origem ? `${url.pathname}${url.search}` : null;
}
