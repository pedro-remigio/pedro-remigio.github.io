/** Liga a composição ao runtime da Cloudflare: bindings via `cloudflare:workers`. */
import { env, waitUntil } from "cloudflare:workers";
import { criarApi } from "../adaptadores/http/api.ts";
import { limitadorCloudflare } from "../adaptadores/http/limitador.ts";
import { montarAplicacao, urlDoSite } from "./aplicacao.ts";

export const https = urlDoSite(env).startsWith("https://");

export const aplicacaoDaRequisicao = (requisicaoId: string) => montarAplicacao(env, env.DB.connectionString, requisicaoId);

export const api = criarApi({
  aplicacao: aplicacaoDaRequisicao,
  limitadores: { autenticacao: limitadorCloudflare(env.LIMITE_AUTENTICACAO), formularios: limitadorCloudflare(env.LIMITE_FORMULARIOS) },
  segredoDoWebhook: env.MP_WEBHOOK_SECRET,
  https,
  adiar: waitUntil,
});

export { waitUntil };
