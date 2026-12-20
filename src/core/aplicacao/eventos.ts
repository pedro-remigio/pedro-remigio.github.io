import { ErroDeDominio, naoEncontrado } from "../compartilhado/erros.ts";
import { type Evento, eventoEhPago, eventoJaComecou } from "../dominio/evento.ts";
import {
  abrirInscricao,
  cancelarPeloParticipante,
  codigoDoCertificado,
  garantirCertificadoDisponivel,
  type Inscricao,
} from "../dominio/inscricao.ts";
import { exigirParticipante } from "./acesso.ts";
import type { Conta, Dependencias, InscricaoComEvento } from "./portas.ts";

export type FiltroDeEventos = "proximos" | "anteriores";
type PedidoComInscricao = { conta: Conta | null; inscricaoId: number };

export function casosDeEventos(deps: Dependencias) {
  async function inscricaoDoParticipante({ conta, inscricaoId }: PedidoComInscricao) {
    const participanteId = exigirParticipante(conta);
    const inscricao = await deps.inscricoes.buscarPorId(inscricaoId);
    // Mesma resposta para "não existe" e "é de outra pessoa": não revela inscrições alheias (OWASP A01).
    if (!inscricao || inscricao.participanteId !== participanteId) throw naoEncontrado("Inscrição não encontrada.");
    const evento = await deps.eventos.buscarPorId(inscricao.eventoId);
    if (!evento) throw naoEncontrado("Evento não encontrado.");
    return { participanteId, inscricao, evento };
  }

  async function checkoutPara(inscricao: Inscricao & { id: number }, evento: Evento, participanteId: number): Promise<string | null> {
    if (inscricao.status !== "pendente" || evento.precoCentavos === null || !inscricao.reservadaAte) return null;
    const participante = await deps.participantes.buscarPorId(participanteId);
    if (!participante) throw naoEncontrado("Participante não encontrado.");
    const { url } = await deps.gateway.criarCheckout({
      inscricaoId: inscricao.id,
      titulo: `Inscrição: ${evento.titulo}`,
      valorCentavos: evento.precoCentavos,
      emailDoPagador: participante.email,
      expiraEm: inscricao.reservadaAte,
    });
    return url;
  }

  return {
    async listar(filtro: FiltroDeEventos): Promise<Evento[]> {
      const agora = deps.relogio.agora();
      if (filtro === "anteriores") return (await deps.eventos.listar(["encerrado"])).reverse();
      const ativos = await deps.eventos.listar(["ativo"]);
      return ativos.filter((evento) => !eventoJaComecou(evento, agora));
    },

    async detalhar({ slug, conta }: { slug: string; conta: Conta | null }) {
      const evento = await deps.eventos.buscarPorSlug(slug);
      if (!evento || evento.status === "cancelado") throw naoEncontrado("Evento não encontrado.");
      const agora = deps.relogio.agora();
      const vagasOcupadas = await deps.eventos.contarVagasOcupadas(evento.id, agora);
      const minhaInscricao =
        conta?.papel === "participante"
          ? ((await deps.inscricoes.listarDoParticipante(conta.id)).find((inscricao) => inscricao.eventoId === evento.id) ?? null)
          : null;
      const aceitaInscricoes = evento.status === "ativo" && !eventoJaComecou(evento, agora);
      return { evento, vagasRestantes: Math.max(evento.capacidade - vagasOcupadas, 0), aceitaInscricoes, minhaInscricao };
    },

    async inscrever({ conta, eventoId }: { conta: Conta | null; eventoId: number }) {
      const participanteId = exigirParticipante(conta);
      const evento = await deps.eventos.buscarPorId(eventoId);
      if (!evento) throw naoEncontrado("Evento não encontrado.");
      if (eventoEhPago(evento) && !deps.recursos.ativo("pagamentos")) {
        throw new ErroDeDominio("indisponivel", "Os pagamentos estão temporariamente indisponíveis. Tente de novo mais tarde.");
      }
      const agora = deps.relogio.agora();
      const inscricao = await deps.inscricoes.reservar(eventoId, participanteId, agora, (contexto) =>
        abrirInscricao({ ...contexto, participanteId, agora }),
      );
      const checkoutUrl = await checkoutPara(inscricao, evento, participanteId);
      deps.registro.info("inscricao_aberta", { inscricaoId: inscricao.id, eventoId, status: inscricao.status });
      return { inscricao, checkoutUrl };
    },

    async cancelarInscricao(pedido: PedidoComInscricao) {
      const { inscricao, evento } = await inscricaoDoParticipante(pedido);
      const cancelada = cancelarPeloParticipante(inscricao, evento, deps.relogio.agora());
      await deps.inscricoes.atualizar({ ...cancelada, id: inscricao.id });
      deps.registro.info("inscricao_cancelada", { inscricaoId: inscricao.id });
    },

    async minhasInscricoes({ conta }: { conta: Conta | null }): Promise<InscricaoComEvento[]> {
      return deps.inscricoes.listarDoParticipante(exigirParticipante(conta));
    },

    async consultarInscricao(pedido: PedidoComInscricao) {
      const { inscricao, evento } = await inscricaoDoParticipante(pedido);
      return { ...inscricao, evento };
    },

    async emitirCertificado(pedido: PedidoComInscricao) {
      const { participanteId, inscricao, evento } = await inscricaoDoParticipante(pedido);
      garantirCertificadoDisponivel(inscricao, evento);
      const participante = await deps.participantes.buscarPorId(participanteId);
      if (!participante) throw naoEncontrado("Participante não encontrado.");
      return {
        codigo: codigoDoCertificado(inscricao.id),
        participante: participante.nome,
        evento: evento.titulo,
        local: evento.local,
        realizadoEm: evento.inicio,
        emitidoEm: deps.relogio.agora(),
      };
    },
  };
}
