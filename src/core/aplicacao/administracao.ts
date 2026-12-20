import { naoEncontrado, regraViolada } from "../compartilhado/erros.ts";
import { type EntradaDoEvento, type Evento, gerarSlug, validarEvento } from "../dominio/evento.ts";
import { exigirAdministrador } from "./acesso.ts";
import type { Conta, Dependencias } from "./portas.ts";

type PedidoDeAdmin = { conta: Conta | null };

export function casosDeAdministracao(deps: Dependencias) {
  async function slugLivre(titulo: string): Promise<string> {
    const base = gerarSlug(titulo) || "evento";
    for (let sufixo = 1; ; sufixo += 1) {
      const candidato = sufixo === 1 ? base : `${base}-${sufixo}`;
      if (!(await deps.eventos.buscarPorSlug(candidato))) return candidato;
    }
  }

  async function eventoExistente(eventoId: number): Promise<Evento> {
    const evento = await deps.eventos.buscarPorId(eventoId);
    if (!evento) throw naoEncontrado("Evento não encontrado.");
    return evento;
  }

  return {
    async painel({ conta }: PedidoDeAdmin) {
      exigirAdministrador(conta);
      const agora = deps.relogio.agora();
      const [eventos, participantes, mensagens] = await Promise.all([deps.eventos.listar(), deps.participantes.listar(), deps.mensagensDeContato.listar()]);
      const eventosComVagas = await Promise.all(
        eventos.reverse().map(async (evento) => ({ ...evento, vagasOcupadas: await deps.eventos.contarVagasOcupadas(evento.id, agora) })),
      );
      return { eventos: eventosComVagas, participantes, mensagens };
    },

    async buscarEvento({ conta, eventoId }: PedidoDeAdmin & { eventoId: number }): Promise<Evento> {
      exigirAdministrador(conta);
      return eventoExistente(eventoId);
    },

    async salvarEvento({ conta, eventoId, dados }: PedidoDeAdmin & { eventoId?: number; dados: EntradaDoEvento }): Promise<Evento> {
      exigirAdministrador(conta);
      const validado = validarEvento(dados);
      const evento = eventoId ? await deps.eventos.atualizar(eventoId, validado) : await deps.eventos.criar({ ...validado, slug: await slugLivre(validado.titulo) });
      deps.registro.info("evento_salvo", { eventoId: evento.id });
      return evento;
    },

    async removerEvento({ conta, eventoId }: PedidoDeAdmin & { eventoId: number }): Promise<void> {
      exigirAdministrador(conta);
      await eventoExistente(eventoId);
      if ((await deps.inscricoes.contarPagasConfirmadas(eventoId)) > 0) {
        throw regraViolada("Este evento tem inscrições pagas. Mude o status para cancelado em vez de removê-lo.");
      }
      await deps.eventos.remover(eventoId);
      deps.registro.info("evento_removido", { eventoId });
    },

    async relatorioDoEvento({ conta, eventoId }: PedidoDeAdmin & { eventoId: number }) {
      exigirAdministrador(conta);
      const evento = await eventoExistente(eventoId);
      const inscricoes = await deps.inscricoes.listarDoEvento(eventoId);
      const contar = (status: string) => inscricoes.filter((inscricao) => inscricao.status === status).length;
      const arrecadadoCentavos = inscricoes.reduce((total, inscricao) => total + (inscricao.status === "confirmada" ? (inscricao.valorPagoCentavos ?? 0) : 0), 0);
      return {
        evento,
        inscricoes,
        totais: { confirmadas: contar("confirmada"), pendentes: contar("pendente"), canceladas: contar("cancelada"), arrecadadoCentavos },
      };
    },
  };
}
