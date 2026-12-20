/**
 * Adaptador HTTP (driving adapter): traduz requisições em chamadas aos casos de uso.
 * Nenhuma regra de negócio mora aqui; só contrato, sessão, segurança da borda e observabilidade.
 */
import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";
import type { Context, MiddlewareHandler } from "hono";
import { csrf } from "hono/csrf";
import { routePath } from "hono/route";
import { secureHeaders } from "hono/secure-headers";
import { ErroDeDominio } from "../../core/compartilhado/erros.ts";
import type { CasosDeUso } from "../../core/aplicacao/casos-de-uso.ts";
import type { Conta, Papel, Registro } from "../../core/aplicacao/portas.ts";
import { verificarAssinatura } from "../mercadopago/mercadopago.ts";
import {
  ContaJson,
  EntradaDeCadastro,
  EntradaDeContato,
  EntradaDeEvento,
  EntradaDeLogin,
  EventoJson,
  InscricaoComEventoJson,
  InscricaoJson,
  ParticipanteJson,
  ProblemaJson,
  paraEventoJson,
  paraInscricaoJson,
  paraParticipanteJson,
} from "./esquemas.ts";
import type { Limitador } from "./limitador.ts";
import { ERRO_INTERNO, problema, problemaDoErro } from "./problemas.ts";
import { apagarSessao, gravarSessao, lerTokenDaSessao } from "./sessao.ts";

export type AplicacaoDaRequisicao = { casos: CasosDeUso; registro: Registro; encerrar(): Promise<void> };

export type OpcoesDaApi = {
  /** Monta os casos de uso para uma requisição (no Workers, com a conexão de banco dela). */
  aplicacao(requisicaoId: string): AplicacaoDaRequisicao;
  limitadores: { autenticacao: Limitador; formularios: Limitador };
  segredoDoWebhook: string | undefined;
  https: boolean;
  /** Trabalho que pode terminar depois da resposta (no Workers, waitUntil). */
  adiar(tarefa: Promise<unknown>): void;
};

type Variaveis = { casos: CasosDeUso; registro: Registro; conta: () => Promise<Conta | null> };
type Contexto = Context<{ Variables: Variaveis }>;

const json = <T extends z.ZodType>(schema: T, description: string) => ({ content: { "application/json": { schema } }, description });
const corpo = <T extends z.ZodType>(schema: T) => ({ body: { content: { "application/json": { schema } }, required: true } });
const erros = (...codigos: number[]) => Object.fromEntries(codigos.map((codigo) => [codigo, json(ProblemaJson, "Problema (RFC 9457)")]));
const semConteudo = { 204: { description: "Feito" } };
const IdNaRota = z.object({ id: z.coerce.number().int().positive().openapi({ param: { name: "id", in: "path" } }) });

export function criarApi(opcoes: OpcoesDaApi) {
  const api = new OpenAPIHono<{ Variables: Variaveis }>({
    defaultHook: (resultado, c) => {
      if (resultado.success) return;
      const { corpo: problemaDeValidacao, status } = problema("validacao", resultado.error.issues[0]?.message ?? "Dados inválidos.");
      return c.json(problemaDeValidacao, status);
    },
  }).basePath("/api");

  api.use("*", secureHeaders(), csrf(), async (c, next) => {
    const inicio = Date.now();
    const requisicaoId = c.req.header("cf-ray") ?? crypto.randomUUID();
    const aplicacao = opcoes.aplicacao(requisicaoId);
    let conta: Promise<Conta | null> | undefined;
    c.set("casos", aplicacao.casos);
    c.set("registro", aplicacao.registro);
    // A sessão só é consultada no banco se a rota precisar dela.
    c.set("conta", () => (conta ??= aplicacao.casos.identidade.sessaoAtual(lerTokenDaSessao(c, opcoes.https))));
    try {
      await next();
    } finally {
      c.header("Cache-Control", "no-store");
      aplicacao.registro.info("requisicao", { metodo: c.req.method, rota: routePath(c, -1), status: c.res.status, duracaoMs: Date.now() - inicio });
      opcoes.adiar(aplicacao.encerrar());
    }
  });

  api.onError((erro, c) => {
    const conhecido = problemaDoErro(erro);
    if (conhecido) return c.json(conhecido.corpo, conhecido.status);
    if ("getResponse" in erro && typeof erro.getResponse === "function") return erro.getResponse() as Response;
    c.get("registro")?.erro("erro_inesperado", { mensagem: erro.message, pilha: erro.stack });
    return c.json(ERRO_INTERNO, 500);
  });

  const limitar = (limitador: Limitador, nome: string): MiddlewareHandler => async (c, next) => {
    const ip = c.req.header("cf-connecting-ip") ?? "local";
    if (!(await limitador.permitir(`${nome}:${ip}`))) {
      throw new ErroDeDominio("limite_excedido", "Muitas tentativas. Espere um minuto e tente de novo.");
    }
    await next();
  };
  const conta = (c: Contexto) => c.get("conta")();
  const entrar = async (c: Contexto, papel: Papel, dados: { email: string; senha: string }) => {
    const sessao = await c.get("casos").identidade.entrar({ ...dados, papel });
    gravarSessao(c, opcoes.https, sessao);
    return sessao.conta;
  };

  // ── Saúde e documentação ────────────────────────────────────────────────────
  api.openapi(createRoute({ method: "get", path: "/saude", tags: ["Sistema"], responses: { 200: json(z.object({ ok: z.literal(true) }), "No ar") } }), (c) =>
    c.json({ ok: true as const }, 200),
  );

  // ── Eventos (público) ───────────────────────────────────────────────────────
  api.openapi(
    createRoute({
      method: "get",
      path: "/eventos",
      tags: ["Eventos"],
      request: { query: z.object({ filtro: z.enum(["proximos", "anteriores"]).default("proximos") }) },
      responses: { 200: json(z.object({ eventos: z.array(EventoJson) }), "Eventos do filtro") },
    }),
    async (c) => {
      const eventos = await c.get("casos").eventos.listar(c.req.valid("query").filtro);
      return c.json({ eventos: eventos.map(paraEventoJson) }, 200);
    },
  );

  api.openapi(
    createRoute({
      method: "get",
      path: "/eventos/{slug}",
      tags: ["Eventos"],
      request: { params: z.object({ slug: z.string().max(80).openapi({ param: { name: "slug", in: "path" } }) }) },
      responses: {
        200: json(
          z.object({ evento: EventoJson, vagasRestantes: z.number().int(), aceitaInscricoes: z.boolean(), minhaInscricao: InscricaoJson.nullable() }),
          "Evento com vagas e, se houver sessão, a inscrição do participante",
        ),
        ...erros(404),
      },
    }),
    async (c) => {
      const detalhe = await c.get("casos").eventos.detalhar({ slug: c.req.valid("param").slug, conta: await conta(c) });
      return c.json(
        { ...detalhe, evento: paraEventoJson(detalhe.evento), minhaInscricao: detalhe.minhaInscricao && paraInscricaoJson(detalhe.minhaInscricao) },
        200,
      );
    },
  );

  // ── Sessão e conta do participante ──────────────────────────────────────────
  api.openapi(
    createRoute({ method: "get", path: "/sessao", tags: ["Sessão"], responses: { 200: json(z.object({ conta: ContaJson.nullable() }), "Sessão atual") } }),
    async (c) => c.json({ conta: await conta(c) }, 200),
  );

  api.openapi(
    createRoute({
      method: "post",
      path: "/sessao",
      tags: ["Sessão"],
      middleware: [limitar(opcoes.limitadores.autenticacao, "login")] as const,
      request: corpo(EntradaDeLogin),
      responses: { 200: json(z.object({ conta: ContaJson }), "Sessão aberta (cookie httpOnly)"), ...erros(400, 401, 429) },
    }),
    async (c) => c.json({ conta: await entrar(c, "participante", c.req.valid("json")) }, 200),
  );

  api.openapi(createRoute({ method: "delete", path: "/sessao", tags: ["Sessão"], responses: semConteudo }), async (c) => {
    await c.get("casos").identidade.sair(lerTokenDaSessao(c, opcoes.https));
    apagarSessao(c, opcoes.https);
    return c.body(null, 204);
  });

  api.openapi(
    createRoute({
      method: "post",
      path: "/participantes",
      tags: ["Participantes"],
      middleware: [limitar(opcoes.limitadores.formularios, "cadastro")] as const,
      request: corpo(EntradaDeCadastro),
      responses: { 201: json(z.object({ conta: ContaJson }), "Conta criada e sessão aberta"), ...erros(400, 409, 429) },
    }),
    async (c) => {
      const sessao = await c.get("casos").identidade.cadastrar(c.req.valid("json"));
      gravarSessao(c, opcoes.https, sessao);
      return c.json({ conta: sessao.conta }, 201);
    },
  );

  api.openapi(
    createRoute({ method: "get", path: "/participantes/eu", tags: ["Participantes"], responses: { 200: json(ParticipanteJson, "Perfil"), ...erros(401, 403) } }),
    async (c) => c.json(paraParticipanteJson(await c.get("casos").identidade.perfil({ conta: await conta(c) })), 200),
  );

  api.openapi(
    createRoute({
      method: "patch",
      path: "/participantes/eu",
      tags: ["Participantes"],
      request: corpo(z.object({ nome: z.string().max(120), telefone: z.string().max(20) })),
      responses: { 200: json(ParticipanteJson, "Perfil atualizado"), ...erros(400, 401, 403) },
    }),
    async (c) => {
      const perfil = await c.get("casos").identidade.atualizarPerfil({ conta: await conta(c), ...c.req.valid("json") });
      return c.json(paraParticipanteJson(perfil), 200);
    },
  );

  api.openapi(
    createRoute({
      method: "post",
      path: "/senha/redefinicao",
      tags: ["Participantes"],
      middleware: [limitar(opcoes.limitadores.formularios, "redefinicao")] as const,
      request: corpo(z.object({ email: z.string().max(254) })),
      responses: { 202: { description: "Se o e-mail existir, o link foi enviado" }, ...erros(429, 503) },
    }),
    async (c) => {
      await c.get("casos").identidade.solicitarRedefinicao(c.req.valid("json"));
      return c.body(null, 202);
    },
  );

  api.openapi(
    createRoute({
      method: "post",
      path: "/senha",
      tags: ["Participantes"],
      middleware: [limitar(opcoes.limitadores.formularios, "nova-senha")] as const,
      request: corpo(z.object({ token: z.string().max(200), novaSenha: z.string().max(128) })),
      responses: { ...semConteudo, ...erros(400, 429) },
    }),
    async (c) => {
      await c.get("casos").identidade.redefinirSenha(c.req.valid("json"));
      return c.body(null, 204);
    },
  );

  // ── Inscrições ──────────────────────────────────────────────────────────────
  api.openapi(
    createRoute({
      method: "post",
      path: "/inscricoes",
      tags: ["Inscrições"],
      request: corpo(z.object({ eventoId: z.number().int().positive() })),
      responses: {
        201: json(
          z.object({ inscricao: InscricaoJson, checkoutUrl: z.url().nullable().openapi({ description: "Presente em evento pago: redirecione o participante" }) }),
          "Inscrição aberta",
        ),
        ...erros(401, 403, 404, 409, 422, 503),
      },
    }),
    async (c) => {
      const { inscricao, checkoutUrl } = await c.get("casos").eventos.inscrever({ conta: await conta(c), eventoId: c.req.valid("json").eventoId });
      return c.json({ inscricao: paraInscricaoJson(inscricao), checkoutUrl }, 201);
    },
  );

  api.openapi(
    createRoute({ method: "get", path: "/inscricoes", tags: ["Inscrições"], responses: { 200: json(z.object({ inscricoes: z.array(InscricaoComEventoJson) }), "Minhas inscrições"), ...erros(401, 403) } }),
    async (c) => {
      const inscricoes = await c.get("casos").eventos.minhasInscricoes({ conta: await conta(c) });
      return c.json({ inscricoes: inscricoes.map((inscricao) => ({ ...paraInscricaoJson(inscricao), evento: paraEventoJson(inscricao.evento) })) }, 200);
    },
  );

  api.openapi(
    createRoute({ method: "get", path: "/inscricoes/{id}", tags: ["Inscrições"], request: { params: IdNaRota }, responses: { 200: json(InscricaoComEventoJson, "Inscrição"), ...erros(401, 403, 404) } }),
    async (c) => {
      const inscricao = await c.get("casos").eventos.consultarInscricao({ conta: await conta(c), inscricaoId: c.req.valid("param").id });
      return c.json({ ...paraInscricaoJson(inscricao), evento: paraEventoJson(inscricao.evento) }, 200);
    },
  );

  api.openapi(
    createRoute({ method: "delete", path: "/inscricoes/{id}", tags: ["Inscrições"], request: { params: IdNaRota }, responses: { ...semConteudo, ...erros(401, 403, 404, 409, 422) } }),
    async (c) => {
      await c.get("casos").eventos.cancelarInscricao({ conta: await conta(c), inscricaoId: c.req.valid("param").id });
      return c.body(null, 204);
    },
  );

  // ── Notificações do Mercado Pago ────────────────────────────────────────────
  api.openapi(
    createRoute({
      method: "post",
      path: "/pagamentos/notificacoes",
      tags: ["Pagamentos"],
      description: "Webhook do Mercado Pago. Exige o cabeçalho x-signature; a situação do pagamento é sempre consultada na API do Mercado Pago.",
      request: { query: z.object({ "data.id": z.string().max(64).optional(), type: z.string().max(40).optional() }) },
      responses: { 200: json(z.object({ resultado: z.string() }), "Recebida"), ...erros(401, 503) },
    }),
    async (c) => {
      const registro = c.get("registro");
      if (!opcoes.segredoDoWebhook) {
        registro.erro("webhook_sem_segredo", {});
        throw new ErroDeDominio("indisponivel", "Notificações ainda não configuradas.");
      }
      const consulta = c.req.valid("query");
      const corpoRecebido = (await c.req.json().catch(() => ({}))) as { type?: string; data?: { id?: string | number } };
      const tipo = consulta.type ?? corpoRecebido.type;
      const pagamentoId = consulta["data.id"] ?? (corpoRecebido.data?.id === undefined ? undefined : String(corpoRecebido.data.id));
      if (tipo !== "payment" || !pagamentoId) return c.json({ resultado: "ignorado" }, 200);
      const valida = await verificarAssinatura({
        assinatura: c.req.header("x-signature") ?? null,
        requestId: c.req.header("x-request-id") ?? null,
        dataId: pagamentoId,
        segredo: opcoes.segredoDoWebhook,
      });
      if (!valida) {
        registro.aviso("webhook_assinatura_invalida", { pagamentoId });
        throw new ErroDeDominio("nao_autenticado", "Assinatura inválida.");
      }
      // Se o Mercado Pago estiver fora, o erro vira 5xx e ele reenvia a notificação depois.
      return c.json({ resultado: await c.get("casos").pagamentos.processarNotificacao(pagamentoId) }, 200);
    },
  );

  // ── Contato ─────────────────────────────────────────────────────────────────
  api.openapi(
    createRoute({
      method: "post",
      path: "/contato",
      tags: ["Contato"],
      middleware: [limitar(opcoes.limitadores.formularios, "contato")] as const,
      request: corpo(EntradaDeContato),
      responses: { 202: { description: "Mensagem registrada" }, ...erros(400, 429) },
    }),
    async (c) => {
      await c.get("casos").contato.enviar(c.req.valid("json"));
      return c.body(null, 202);
    },
  );

  // ── Administração ───────────────────────────────────────────────────────────
  api.openapi(
    createRoute({
      method: "post",
      path: "/admin/sessao",
      tags: ["Administração"],
      middleware: [limitar(opcoes.limitadores.autenticacao, "login-admin")] as const,
      request: corpo(EntradaDeLogin),
      responses: { 200: json(z.object({ conta: ContaJson }), "Sessão de administrador aberta"), ...erros(400, 401, 429) },
    }),
    async (c) => c.json({ conta: await entrar(c, "admin", c.req.valid("json")) }, 200),
  );

  api.openapi(
    createRoute({ method: "post", path: "/admin/eventos", tags: ["Administração"], request: corpo(EntradaDeEvento), responses: { 201: json(EventoJson, "Evento criado"), ...erros(400, 401, 403) } }),
    async (c) => {
      const evento = await c.get("casos").administracao.salvarEvento({ conta: await conta(c), dados: c.req.valid("json") });
      return c.json(paraEventoJson(evento), 201);
    },
  );

  api.openapi(
    createRoute({
      method: "put",
      path: "/admin/eventos/{id}",
      tags: ["Administração"],
      request: { params: IdNaRota, ...corpo(EntradaDeEvento) },
      responses: { 200: json(EventoJson, "Evento atualizado"), ...erros(400, 401, 403, 404) },
    }),
    async (c) => {
      const evento = await c.get("casos").administracao.salvarEvento({ conta: await conta(c), eventoId: c.req.valid("param").id, dados: c.req.valid("json") });
      return c.json(paraEventoJson(evento), 200);
    },
  );

  api.openapi(
    createRoute({ method: "delete", path: "/admin/eventos/{id}", tags: ["Administração"], request: { params: IdNaRota }, responses: { ...semConteudo, ...erros(401, 403, 404, 422) } }),
    async (c) => {
      await c.get("casos").administracao.removerEvento({ conta: await conta(c), eventoId: c.req.valid("param").id });
      return c.body(null, 204);
    },
  );

  api.openapi(
    createRoute({
      method: "get",
      path: "/admin/eventos/{id}/relatorio",
      tags: ["Administração"],
      request: { params: IdNaRota },
      responses: {
        200: json(
          z.object({
            evento: EventoJson,
            totais: z.object({ confirmadas: z.number().int(), pendentes: z.number().int(), canceladas: z.number().int(), arrecadadoCentavos: z.number().int() }),
            inscricoes: z.array(InscricaoJson.extend({ participante: ParticipanteJson })),
          }),
          "Relatório do evento, com documento completo para o credenciamento",
        ),
        ...erros(401, 403, 404),
      },
    }),
    async (c) => {
      const relatorio = await c.get("casos").administracao.relatorioDoEvento({ conta: await conta(c), eventoId: c.req.valid("param").id });
      return c.json(
        {
          evento: paraEventoJson(relatorio.evento),
          totais: relatorio.totais,
          inscricoes: relatorio.inscricoes.map((inscricao) => ({
            ...paraInscricaoJson(inscricao),
            participante: paraParticipanteJson(inscricao.participante, { documentoCompleto: true }),
          })),
        },
        200,
      );
    },
  );

  api.doc31("/openapi.json", {
    openapi: "3.1.0",
    info: { title: "Remigio Eventos API", version: "2.0.0", description: "Eventos, inscrições e pagamentos. Erros seguem RFC 9457 (Problem Details)." },
    servers: [{ url: "https://eventos.pedroremigio.com.br" }],
  });

  return api;
}
