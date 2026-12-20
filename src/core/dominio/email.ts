import { invalido } from "../compartilhado/erros.ts";

const FORMATO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** E-mail normalizado (sem espaços, minúsculo): é a chave de login do participante. */
export function criarEmail(valor: string): string {
  const email = valor.trim().toLowerCase();
  if (email.length > 254 || !FORMATO.test(email)) throw invalido("E-mail inválido.");
  return email;
}
