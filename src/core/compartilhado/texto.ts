import { invalido } from "./erros.ts";

export function textoObrigatorio(valor: string, campo: string, maximo: number): string {
  const texto = valor.trim();
  if (texto.length === 0) throw invalido(`Preencha o campo ${campo}.`);
  if (texto.length > maximo) throw invalido(`O campo ${campo} aceita no máximo ${maximo} caracteres.`);
  return texto;
}

/** Telefone com DDD, guardado só com dígitos (aceita +55). */
export function telefone(valor: string): string {
  const digitos = valor.replace(/\D/g, "");
  if (digitos.length < 10 || digitos.length > 13) throw invalido("Telefone inválido. Informe com DDD.");
  return digitos;
}
