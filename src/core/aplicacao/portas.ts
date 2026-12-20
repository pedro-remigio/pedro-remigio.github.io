/**
 * Portas (Ports & Adapters): o que a aplicação precisa do mundo de fora.
 * Cada interface é pequena e tem pelo menos dois adaptadores (Postgres/Cloudflare e memória).
 */
import type { Documento } from "../dominio/documento.ts";
import type { DadosDoEvento, Evento, StatusEvento } from "../dominio/evento.ts";
import type { Inscricao, PagamentoConsultado } from "../dominio/inscricao.ts";

export type Participante = {
  readonly id: number;
  readonly nome: string;
  readonly email: string;
  readonly documento: Documento;
  readonly telefone: string;
  readonly criadoEm: Date;
};

export type Papel = "participante" | "admin";
export type Conta = { readonly papel: Papel; readonly id: number };

export type MensagemDeContato = {
  readonly nome: string;
  readonly email: string;
  readonly telefone: string;
  readonly assunto: string;
  readonly mensagem: string;
};

export type InscricaoComEvento = Inscricao & { readonly id: number; readonly evento: Evento };
export type InscricaoComParticipante = Inscricao & { readonly id: number; readonly participante: Participante };

export interface Eventos {
  listar(status?: readonly StatusEvento[]): Promise<Evento[]>;
  buscarPorId(id: number): Promise<Evento | null>;
  buscarPorSlug(slug: string): Promise<Evento | null>;
  criar(dados: DadosDoEvento & { slug: string }): Promise<Evento>;
  atualizar(id: number, dados: DadosDoEvento): Promise<Evento>;
  remover(id: number): Promise<void>;
  contarVagasOcupadas(eventoId: number, agora: Date): Promise<number>;
}

export type ContextoDaReserva = { evento: Evento; vagasOcupadas: number; existente: Inscricao | null };

export interface Inscricoes {
  /**
   * Roda `decidir` com o evento travado para outras reservas (sem corrida por vagas)
   * e grava a inscrição que ele devolver. Lança se o evento não existir.
   */
  reservar(eventoId: number, participanteId: number, agora: Date, decidir: (contexto: ContextoDaReserva) => Inscricao): Promise<Inscricao & { id: number }>;
  buscarPorId(id: number): Promise<(Inscricao & { id: number }) | null>;
  atualizar(inscricao: Inscricao & { id: number }): Promise<void>;
  listarDoParticipante(participanteId: number): Promise<InscricaoComEvento[]>;
  listarDoEvento(eventoId: number): Promise<InscricaoComParticipante[]>;
  contarPagasConfirmadas(eventoId: number): Promise<number>;
}

export interface Participantes {
  /** Lança conflito se e-mail ou documento já existirem. */
  criar(dados: Omit<Participante, "id" | "criadoEm"> & { senhaHash: string }): Promise<Participante>;
  buscarPorId(id: number): Promise<Participante | null>;
  buscarCredenciais(email: string): Promise<{ id: number; senhaHash: string } | null>;
  atualizarPerfil(id: number, dados: { nome: string; telefone: string }): Promise<Participante>;
  atualizarSenha(id: number, senhaHash: string): Promise<void>;
  listar(): Promise<Participante[]>;
}

export interface Administradores {
  buscarCredenciais(email: string): Promise<{ id: number; senhaHash: string } | null>;
}

export interface Sessoes {
  criar(sessao: { tokenHash: string; conta: Conta; expiraEm: Date }): Promise<void>;
  buscar(tokenHash: string, agora: Date): Promise<Conta | null>;
  remover(tokenHash: string): Promise<void>;
  removerDaConta(conta: Conta): Promise<void>;
}

export interface TokensDeRedefinicao {
  /** Grava o novo token e invalida os anteriores do mesmo participante. */
  criar(token: { tokenHash: string; participanteId: number; expiraEm: Date }): Promise<void>;
  /** Marca como usado e devolve o participante, ou null se inválido, usado ou vencido. */
  consumir(tokenHash: string, agora: Date): Promise<number | null>;
}

export interface MensagensDeContato {
  registrar(mensagem: MensagemDeContato): Promise<void>;
  listar(): Promise<(MensagemDeContato & { id: number; criadaEm: Date })[]>;
}

export interface Senhas {
  gerarHash(senha: string): Promise<string>;
  /** Com hash null, gasta o mesmo tempo e devolve false (não revela se a conta existe). */
  conferir(senha: string, hash: string | null): Promise<boolean>;
}

export interface Tokens {
  gerar(): string;
  resumir(token: string): Promise<string>;
}

export interface Relogio {
  agora(): Date;
}

export interface Mensageiro {
  enviar(email: { para: string; assunto: string; texto: string }): Promise<void>;
}

export type PedidoDeCheckout = {
  inscricaoId: number;
  titulo: string;
  valorCentavos: number;
  emailDoPagador: string;
  expiraEm: Date;
};

export interface GatewayDePagamento {
  criarCheckout(pedido: PedidoDeCheckout): Promise<{ url: string }>;
  consultarPagamento(pagamentoId: string): Promise<PagamentoConsultado>;
}

export type NomeDoRecurso = "pagamentos" | "email_de_redefinicao";

/** Feature flags: liga e desliga funcionalidades sem novo deploy. */
export interface Recursos {
  ativo(nome: NomeDoRecurso): boolean;
}

export interface Registro {
  info(evento: string, dados?: Record<string, unknown>): void;
  aviso(evento: string, dados?: Record<string, unknown>): void;
  erro(evento: string, dados?: Record<string, unknown>): void;
}

export type Dependencias = {
  eventos: Eventos;
  inscricoes: Inscricoes;
  participantes: Participantes;
  administradores: Administradores;
  sessoes: Sessoes;
  tokensDeRedefinicao: TokensDeRedefinicao;
  mensagensDeContato: MensagensDeContato;
  senhas: Senhas;
  tokens: Tokens;
  relogio: Relogio;
  mensageiro: Mensageiro;
  gateway: GatewayDePagamento;
  recursos: Recursos;
  registro: Registro;
  /** Endereço público do site, usado em links de e-mail. */
  urlDoSite: string;
};
