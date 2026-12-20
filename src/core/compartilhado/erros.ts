/** Categorias de falha que a aplicação conhece. Os adaptadores traduzem cada uma (ex.: HTTP 404, 409). */
export type TipoDeErro =
  | "validacao"
  | "nao_encontrado"
  | "conflito"
  | "regra_de_negocio"
  | "nao_autenticado"
  | "proibido"
  | "limite_excedido"
  | "indisponivel";

export class ErroDeDominio extends Error {
  readonly tipo: TipoDeErro;

  constructor(tipo: TipoDeErro, mensagem: string) {
    super(mensagem);
    this.name = "ErroDeDominio";
    this.tipo = tipo;
  }
}

export const invalido = (mensagem: string) => new ErroDeDominio("validacao", mensagem);
export const naoEncontrado = (mensagem: string) => new ErroDeDominio("nao_encontrado", mensagem);
export const conflito = (mensagem: string) => new ErroDeDominio("conflito", mensagem);
export const regraViolada = (mensagem: string) => new ErroDeDominio("regra_de_negocio", mensagem);
export const naoAutenticado = (mensagem = "Faça login para continuar.") => new ErroDeDominio("nao_autenticado", mensagem);
export const proibido = (mensagem: string) => new ErroDeDominio("proibido", mensagem);
