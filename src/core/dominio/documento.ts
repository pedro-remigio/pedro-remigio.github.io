import { invalido } from "../compartilhado/erros.ts";

export type TipoDocumento = "cpf" | "passaporte";
export type Documento = { readonly tipo: TipoDocumento; readonly numero: string };

const PASSAPORTE = /^[A-Z0-9]{6,9}$/;

export function criarDocumento(tipo: TipoDocumento, valor: string): Documento {
  if (tipo === "passaporte") return criarPassaporte(valor);
  return criarCpf(valor);
}

export function mascararDocumento({ tipo, numero }: Documento): string {
  if (tipo === "passaporte") return `${numero.slice(0, 2)}${"*".repeat(numero.length - 2)}`;
  return `***.${numero.slice(3, 6)}.${numero.slice(6, 9)}-**`;
}

function criarPassaporte(valor: string): Documento {
  const numero = valor.trim().toUpperCase();
  if (!PASSAPORTE.test(numero)) throw invalido("Passaporte inválido.");
  return { tipo: "passaporte", numero };
}

function criarCpf(valor: string): Documento {
  const numero = valor.replace(/\D/g, "");
  if (!cpfValido(numero)) throw invalido("CPF inválido.");
  return { tipo: "cpf", numero };
}

function cpfValido(numero: string): boolean {
  if (!/^\d{11}$/.test(numero) || /^(\d)\1{10}$/.test(numero)) return false;
  const digitos = [...numero].map(Number);
  return digitoVerificador(digitos.slice(0, 9)) === digitos[9] && digitoVerificador(digitos.slice(0, 10)) === digitos[10];
}

function digitoVerificador(base: number[]): number {
  const soma = base.reduce((total, digito, indice) => total + digito * (base.length + 1 - indice), 0);
  const resto = (soma * 10) % 11;
  return resto === 10 ? 0 : resto;
}
