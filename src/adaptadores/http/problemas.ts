import type { ContentfulStatusCode } from "hono/utils/http-status";
import { ErroDeDominio, type TipoDeErro } from "../../core/compartilhado/erros.ts";

const STATUS: Record<TipoDeErro, ContentfulStatusCode> = {
  validacao: 400,
  nao_autenticado: 401,
  proibido: 403,
  nao_encontrado: 404,
  conflito: 409,
  regra_de_negocio: 422,
  limite_excedido: 429,
  indisponivel: 503,
};

const TITULOS: Record<TipoDeErro, string> = {
  validacao: "Dados inválidos",
  nao_autenticado: "Não autenticado",
  proibido: "Acesso negado",
  nao_encontrado: "Não encontrado",
  conflito: "Conflito",
  regra_de_negocio: "Operação não permitida",
  limite_excedido: "Muitas tentativas",
  indisponivel: "Serviço indisponível",
};

export type Problema = { type: string; title: string; status: number; detail: string; codigo: TipoDeErro | "erro_interno" };

/** Corpo de erro no formato Problem Details (RFC 9457), o mesmo para toda a API. */
export function problema(tipo: TipoDeErro, detalhe: string): { corpo: Problema; status: ContentfulStatusCode } {
  const status = STATUS[tipo];
  return { status, corpo: { type: "about:blank", title: TITULOS[tipo], status, detail: detalhe, codigo: tipo } };
}

export function problemaDoErro(erro: unknown): { corpo: Problema; status: ContentfulStatusCode } | null {
  return erro instanceof ErroDeDominio ? problema(erro.tipo, erro.message) : null;
}

export const ERRO_INTERNO: Problema = {
  type: "about:blank",
  title: "Erro interno",
  status: 500,
  detail: "Algo deu errado do nosso lado. Tente de novo em instantes.",
  codigo: "erro_interno",
};
