/**
 * Raiz de composição: o único lugar que conhece todos os adaptadores e os liga às portas.
 * Recebe o ambiente como parâmetro para servir tanto ao Workers quanto a scripts e testes.
 */
import { tokensWebCrypto } from "../adaptadores/cripto/tokens.ts";
import { mensageiroNoLog, mensageiroResend } from "../adaptadores/email/mensageiros.ts";
import { type Ambiente, recursosDoAmbiente, registroEmJson } from "../adaptadores/ambiente/ambiente.ts";
import type { AplicacaoDaRequisicao } from "../adaptadores/http/api.ts";
import { gatewayMercadoPago } from "../adaptadores/mercadopago/mercadopago.ts";
import { bancoPorRequisicao } from "../adaptadores/postgres/banco.ts";
import { repositoriosNoPostgres } from "../adaptadores/postgres/repositorios.ts";
import { criarCasosDeUso } from "../core/aplicacao/casos-de-uso.ts";

export const urlDoSite = (ambiente: Ambiente) => ambiente.URL_DO_SITE ?? "http://localhost:4321";

export function montarAplicacao(ambiente: Ambiente, connectionString: string, requisicaoId: string): AplicacaoDaRequisicao {
  const banco = bancoPorRequisicao(connectionString);
  const registro = registroEmJson({ requisicaoId });
  const site = urlDoSite(ambiente);
  const casos = criarCasosDeUso({
    ...repositoriosNoPostgres(banco),
    tokens: tokensWebCrypto,
    relogio: { agora: () => new Date() },
    mensageiro: ambiente.RESEND_API_KEY
      ? mensageiroResend({ apiKey: ambiente.RESEND_API_KEY, remetente: ambiente.EMAIL_REMETENTE ?? "Remigio Eventos <nao-responda@pedroremigio.com.br>" })
      : mensageiroNoLog(registro),
    gateway: gatewayMercadoPago({ accessToken: ambiente.MP_ACCESS_TOKEN ?? "", urlDoSite: site, urlDaApi: ambiente.MP_API_URL }),
    recursos: recursosDoAmbiente(ambiente),
    registro,
    urlDoSite: site,
  });
  return { casos, registro, encerrar: () => banco.encerrar() };
}
