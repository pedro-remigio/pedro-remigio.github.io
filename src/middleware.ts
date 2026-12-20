import { defineMiddleware } from "astro:middleware";
import type { AplicacaoDaRequisicao } from "./adaptadores/http/api.ts";
import { nomeDoCookie } from "./adaptadores/http/sessao.ts";
import { aplicacaoDaRequisicao, https, waitUntil } from "./composicao/cloudflare.ts";
import { CABECALHOS_DE_SEGURANCA } from "./seguranca.ts";

/** Páginas renderizadas no servidor: casos de uso sob demanda, sessão pelo cookie e cabeçalhos de segurança. */
export const onRequest = defineMiddleware(async (contexto, next) => {
  if (contexto.isPrerendered || contexto.url.pathname.startsWith("/api/")) return next();

  let aplicacao: AplicacaoDaRequisicao | undefined;
  const obter = () => (aplicacao ??= aplicacaoDaRequisicao(contexto.request.headers.get("cf-ray") ?? crypto.randomUUID()));
  let conta: ReturnType<App.Locals["conta"]> | undefined;
  contexto.locals.casos = () => obter().casos;
  contexto.locals.conta = () => (conta ??= obter().casos.identidade.sessaoAtual(contexto.cookies.get(nomeDoCookie(https))?.value));

  const resposta = await next();
  for (const [nome, valor] of Object.entries(CABECALHOS_DE_SEGURANCA)) resposta.headers.set(nome, valor);
  resposta.headers.set("Cache-Control", "private, no-store");
  if (!aplicacao) return resposta;
  const aberta = aplicacao;
  // Fecha a conexão com o banco só depois que a página terminou de ser enviada.
  const fechar = new TransformStream({ flush: () => waitUntil(aberta.encerrar()) });
  return new Response(resposta.body?.pipeThrough(fechar) ?? null, resposta);
});
