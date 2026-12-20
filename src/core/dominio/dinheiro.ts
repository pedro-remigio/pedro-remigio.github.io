import { invalido } from "../compartilhado/erros.ts";

const REAIS = /^\d{1,6}([.,]\d{1,2})?$/;
const formatador = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** Converte o preço digitado em reais para centavos. Vazio = evento gratuito (null). */
export function precoEmCentavos(valor: string): number | null {
  const texto = valor.trim();
  if (texto === "") return null;
  if (!REAIS.test(texto)) throw invalido("Preço inválido.");
  const [inteiro = "0", fracao = ""] = texto.split(/[.,]/);
  const centavos = Number(inteiro) * 100 + Number(fracao.padEnd(2, "0"));
  if (centavos <= 0) throw invalido("Preço inválido.");
  return centavos;
}

export function formatarReais(centavos: number): string {
  return formatador.format(centavos / 100).replace(/\u00a0/g, " ");
}
