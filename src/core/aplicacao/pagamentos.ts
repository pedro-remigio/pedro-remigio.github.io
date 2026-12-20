import { ErroDeDominio } from "../compartilhado/erros.ts";
import { aplicarPagamento } from "../dominio/inscricao.ts";
import type { Dependencias } from "./portas.ts";

export type ResultadoDaNotificacao = "atualizado" | "sem_mudanca" | "ignorado";

export function casosDePagamentos(deps: Dependencias) {
  return {
    /**
     * A notificação só diz "olhe o pagamento X". A situação real vem sempre do Mercado Pago,
     * então uma notificação forjada não consegue confirmar inscrição nenhuma.
     */
    async processarNotificacao(pagamentoId: string): Promise<ResultadoDaNotificacao> {
      const pagamento = await deps.gateway.consultarPagamento(pagamentoId);
      const inscricao = await deps.inscricoes.buscarPorId(pagamento.inscricaoId);
      const evento = inscricao && (await deps.eventos.buscarPorId(inscricao.eventoId));
      if (!inscricao || !evento) {
        deps.registro.aviso("pagamento_sem_inscricao", { pagamentoId, inscricaoId: pagamento.inscricaoId });
        return "ignorado";
      }
      try {
        const atualizada = aplicarPagamento(inscricao, evento, pagamento);
        if (atualizada === inscricao) return "sem_mudanca";
        await deps.inscricoes.atualizar({ ...atualizada, id: inscricao.id });
        deps.registro.info("pagamento_aplicado", { pagamentoId, inscricaoId: inscricao.id, situacao: pagamento.situacao, status: atualizada.status });
        return "atualizado";
      } catch (erro) {
        if (!(erro instanceof ErroDeDominio) || erro.tipo !== "validacao") throw erro;
        deps.registro.aviso("pagamento_divergente", { pagamentoId, inscricaoId: inscricao.id, valorCentavos: pagamento.valorCentavos, moeda: pagamento.moeda });
        return "ignorado";
      }
    },
  };
}
