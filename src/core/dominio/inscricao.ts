import { conflito, invalido, regraViolada } from "../compartilhado/erros.ts";
import { type Evento, eventoEhPago, eventoJaComecou } from "./evento.ts";

export type StatusInscricao = "confirmada" | "pendente" | "cancelada";

export type Inscricao = {
  /** null enquanto a inscrição ainda não foi gravada. */
  readonly id: number | null;
  readonly participanteId: number;
  readonly eventoId: number;
  readonly status: StatusInscricao;
  readonly reservadaAte: Date | null;
  readonly pagamentoId: string | null;
  readonly valorPagoCentavos: number | null;
  readonly criadaEm: Date;
};

export type SituacaoDoPagamento = "aprovado" | "pendente" | "recusado" | "estornado";
export type PagamentoConsultado = {
  readonly id: string;
  readonly situacao: SituacaoDoPagamento;
  readonly inscricaoId: number;
  readonly valorCentavos: number;
  readonly moeda: string;
};

export const DURACAO_DA_RESERVA_MS = 30 * 60 * 1000;

export function ocupaVaga(inscricao: Inscricao, agora: Date): boolean {
  if (inscricao.status === "confirmada") return true;
  return inscricao.status === "pendente" && reservaValida(inscricao, agora);
}

type PedidoDeInscricao = {
  evento: Evento;
  participanteId: number;
  vagasOcupadas: number;
  existente: Inscricao | null;
  agora: Date;
};

export function abrirInscricao({ evento, participanteId, vagasOcupadas, existente, agora }: PedidoDeInscricao): Inscricao {
  if (evento.status !== "ativo") throw regraViolada("As inscrições para este evento estão encerradas.");
  if (eventoJaComecou(evento, agora)) throw regraViolada("Este evento já aconteceu.");
  if (existente?.status === "confirmada") throw conflito("Você já está inscrito neste evento.");

  const vagasDosOutros = existente && ocupaVaga(existente, agora) ? vagasOcupadas - 1 : vagasOcupadas;
  if (vagasDosOutros >= evento.capacidade) throw regraViolada("As vagas deste evento esgotaram.");

  const base = existente ?? { id: null, participanteId, eventoId: evento.id, pagamentoId: null, valorPagoCentavos: null, criadaEm: agora };
  if (!eventoEhPago(evento)) return { ...base, status: "confirmada", reservadaAte: null };
  return { ...base, status: "pendente", reservadaAte: new Date(agora.getTime() + DURACAO_DA_RESERVA_MS) };
}

/** Aplica o que o Mercado Pago informou. Idempotente: a mesma notificação pode chegar várias vezes. */
export function aplicarPagamento(inscricao: Inscricao, evento: Evento, pagamento: PagamentoConsultado): Inscricao {
  if (pagamento.situacao === "aprovado") return aprovar(inscricao, evento, pagamento);
  if (pagamento.situacao === "estornado") return estornar(inscricao, pagamento);
  if (pagamento.situacao === "recusado" && inscricao.status === "pendente") {
    return { ...inscricao, status: "cancelada", reservadaAte: null, pagamentoId: pagamento.id };
  }
  if (pagamento.situacao === "pendente" && inscricao.status === "pendente") return { ...inscricao, pagamentoId: pagamento.id };
  return inscricao;
}

export function cancelarPeloParticipante(inscricao: Inscricao, evento: Evento, agora: Date): Inscricao {
  if (inscricao.status === "cancelada") throw conflito("Esta inscrição já está cancelada.");
  if (eventoJaComecou(evento, agora)) throw regraViolada("Não é possível cancelar a inscrição de um evento que já aconteceu.");
  if (inscricao.valorPagoCentavos !== null) {
    throw regraViolada("Inscrições pagas são canceladas pelo atendimento, para que o reembolso seja feito. Fale com a gente pela página de contato.");
  }
  return { ...inscricao, status: "cancelada", reservadaAte: null };
}

export function codigoDoCertificado(inscricaoId: number): string {
  return `INS-${String(inscricaoId).padStart(6, "0")}`;
}

export function garantirCertificadoDisponivel(inscricao: Inscricao, evento: Evento): void {
  if (inscricao.status !== "confirmada") throw regraViolada("Só inscrições confirmadas têm certificado.");
  if (evento.status !== "encerrado") throw regraViolada("O certificado fica disponível depois que o evento for encerrado.");
}

function reservaValida(inscricao: Inscricao, agora: Date): boolean {
  return inscricao.reservadaAte !== null && inscricao.reservadaAte.getTime() > agora.getTime();
}

function aprovar(inscricao: Inscricao, evento: Evento, pagamento: PagamentoConsultado): Inscricao {
  if (pagamento.moeda !== "BRL" || pagamento.valorCentavos !== evento.precoCentavos) {
    throw invalido(`Pagamento ${pagamento.id} não confere com o preço do evento.`);
  }
  return { ...inscricao, status: "confirmada", reservadaAte: null, pagamentoId: pagamento.id, valorPagoCentavos: pagamento.valorCentavos };
}

function estornar(inscricao: Inscricao, pagamento: PagamentoConsultado): Inscricao {
  if (inscricao.pagamentoId !== pagamento.id) return inscricao;
  return { ...inscricao, status: "cancelada", reservadaAte: null };
}
