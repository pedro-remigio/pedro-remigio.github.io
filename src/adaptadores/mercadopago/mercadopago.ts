import { ErroDeDominio } from "../../core/compartilhado/erros.ts";
import type { SituacaoDoPagamento } from "../../core/dominio/inscricao.ts";
import type { GatewayDePagamento } from "../../core/aplicacao/portas.ts";

type Configuracao = {
  accessToken: string;
  urlDoSite: string;
  /** Trocável nos testes E2E por um servidor falso. */
  urlDaApi?: string;
  fetch?: typeof globalThis.fetch;
};

const SITUACOES: Record<string, SituacaoDoPagamento> = {
  approved: "aprovado",
  authorized: "pendente",
  pending: "pendente",
  in_process: "pendente",
  in_mediation: "pendente",
  rejected: "recusado",
  cancelled: "recusado",
  refunded: "estornado",
  charged_back: "estornado",
};

export function gatewayMercadoPago({ accessToken, urlDoSite, urlDaApi = "https://api.mercadopago.com", fetch = globalThis.fetch }: Configuracao): GatewayDePagamento {
  async function chamar(caminho: string, init: RequestInit = {}) {
    const resposta = await fetch(`${urlDaApi}${caminho}`, {
      ...init,
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10_000),
    }).catch(() => {
      throw new ErroDeDominio("indisponivel", "Não conseguimos falar com o Mercado Pago agora. Tente de novo em instantes.");
    });
    if (!resposta.ok) {
      throw new ErroDeDominio("indisponivel", `Mercado Pago respondeu ${resposta.status} em ${caminho}. Tente de novo em instantes.`);
    }
    return resposta.json() as Promise<Record<string, unknown>>;
  }

  return {
    async criarCheckout(pedido) {
      const preferencia = await chamar("/checkout/preferences", {
        method: "POST",
        body: JSON.stringify({
          items: [{ id: `inscricao-${pedido.inscricaoId}`, title: pedido.titulo, quantity: 1, unit_price: pedido.valorCentavos / 100, currency_id: "BRL" }],
          payer: { email: pedido.emailDoPagador },
          external_reference: String(pedido.inscricaoId),
          notification_url: `${urlDoSite}/api/pagamentos/notificacoes`,
          back_urls: { success: `${urlDoSite}/pagamento/retorno`, pending: `${urlDoSite}/pagamento/retorno`, failure: `${urlDoSite}/pagamento/retorno` },
          auto_return: "approved",
          // Boleto leva dias para compensar e a reserva da vaga dura 30 minutos: só cartão e Pix.
          payment_methods: { excluded_payment_types: [{ id: "ticket" }] },
          expires: true,
          expiration_date_to: pedido.expiraEm.toISOString(),
          // Pix gerado dentro da reserva também vence com ela: ninguém paga por uma vaga que já foi liberada.
          date_of_expiration: pedido.expiraEm.toISOString(),
          statement_descriptor: "REMIGIOEVENTOS",
        }),
      });
      return { url: String(preferencia.init_point) };
    },

    async consultarPagamento(pagamentoId) {
      const pagamento = await chamar(`/v1/payments/${encodeURIComponent(pagamentoId)}`);
      return {
        id: String(pagamento.id),
        situacao: SITUACOES[String(pagamento.status)] ?? "pendente",
        inscricaoId: Number(pagamento.external_reference),
        valorCentavos: Math.round(Number(pagamento.transaction_amount) * 100),
        moeda: String(pagamento.currency_id),
      };
    },
  };
}

type DadosDaAssinatura = { assinatura: string | null; requestId: string | null; dataId: string; segredo: string };

/**
 * Confere o cabeçalho x-signature (HMAC-SHA256 do manifesto "id:...;request-id:...;ts:...;") com a chave secreta
 * do painel. É a primeira barreira; a segunda é que o caso de uso sempre consulta o pagamento na API do Mercado Pago.
 */
export async function verificarAssinatura({ assinatura, requestId, dataId, segredo }: DadosDaAssinatura): Promise<boolean> {
  if (!assinatura || !segredo) return false;
  const partes = Object.fromEntries(assinatura.split(",").map((parte) => parte.split("=").map((texto) => texto.trim())));
  const { ts, v1 } = partes as { ts?: string; v1?: string };
  if (!ts || !v1) return false;
  const id = /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
  const manifesto = [`id:${id};`, requestId ? `request-id:${requestId};` : "", `ts:${ts};`].join("");
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const esperado = new Uint8Array(await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(manifesto)));
  return iguaisEmTempoConstante(esperado, hexParaBytes(v1));
}

function hexParaBytes(hex: string): Uint8Array {
  if (!/^[0-9a-f]*$/i.test(hex) || hex.length % 2 !== 0) return new Uint8Array();
  return new Uint8Array(hex.match(/../g)?.map((par) => parseInt(par, 16)) ?? []);
}

function iguaisEmTempoConstante(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let indice = 0; indice < a.length; indice += 1) diferenca |= a[indice]! ^ b[indice]!;
  return diferenca === 0;
}
