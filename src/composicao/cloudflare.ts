/** Liga a composição ao runtime da Cloudflare: bindings via `cloudflare:workers`. */
import { env, waitUntil } from "cloudflare:workers";
import { criarApi } from "../adaptadores/http/api.ts";
import { limitadorCloudflare } from "../adaptadores/http/limitador.ts";
import type { Ambiente } from "../adaptadores/ambiente/ambiente.ts";
import { montarAplicacao, urlDoSite } from "./aplicacao.ts";

// Os segredos ficam fora do cloudflare.config.ts (ver comentário lá), então só existem no tipo Ambiente.
const segredos: Ambiente = env;

export const https = urlDoSite(env).startsWith("https://");

export const aplicacaoDaRequisicao = (requisicaoId: string) => montarAplicacao(env, env.DB.connectionString, requisicaoId);

export const api = criarApi({
  aplicacao: aplicacaoDaRequisicao,
  limitadores: { autenticacao: limitadorCloudflare(env.LIMITE_AUTENTICACAO), formularios: limitadorCloudflare(env.LIMITE_FORMULARIOS) },
  segredoDoWebhook: segredos.MP_WEBHOOK_SECRET,
  https,
  adiar: waitUntil,
});

export { waitUntil };
