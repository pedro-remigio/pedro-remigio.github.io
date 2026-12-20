import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { criarApi } from "../../src/adaptadores/http/api.ts";
import { limitadorEmMemoria } from "../../src/adaptadores/http/limitador.ts";
import { criarDependenciasEmMemoria } from "../../src/adaptadores/memoria/index.ts";
import { criarCasosDeUso } from "../../src/core/aplicacao/casos-de-uso.ts";

const SITE = "https://eventos.exemplo";
const SEGREDO = "segredo-do-painel";

function servidor() {
  const memoria = criarDependenciasEmMemoria({ agora: new Date("2027-03-01T12:00:00Z") });
  const casos = criarCasosDeUso(memoria.deps);
  const api = criarApi({
    aplicacao: () => ({ casos, registro: memoria.deps.registro, encerrar: async () => {} }),
    limitadores: { autenticacao: limitadorEmMemoria({ maximo: 5, janelaMs: 60_000 }), formularios: limitadorEmMemoria({ maximo: 20, janelaMs: 60_000 }) },
    segredoDoWebhook: SEGREDO,
    https: true,
    adiar: () => {},
  });
  const chamar = (metodo: string, caminho: string, opcoes: { corpo?: unknown; cookie?: string; cabecalhos?: Record<string, string> } = {}) =>
    api.request(`${SITE}${caminho}`, {
      method: metodo,
      headers: { "content-type": "application/json", origin: SITE, ...(opcoes.cookie ? { cookie: opcoes.cookie } : {}), ...opcoes.cabecalhos },
      body: opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo),
    });
  const cadastrar = async (email = "ana@exemplo.com") => {
    const resposta = await chamar("POST", "/api/participantes", {
      corpo: { nome: "Ana", email, tipoDocumento: "cpf", documento: "529.982.247-25", telefone: "82999990000", senha: "senha-boa-123" },
    });
    return { resposta, cookie: (resposta.headers.get("set-cookie") ?? "").split(";")[0] ?? "" };
  };
  return { memoria, casos, api, chamar, cadastrar };
}

describe("Sessão por cookie", () => {
  it("o cadastro abre sessão num cookie httpOnly, Secure, SameSite=Lax e com prefixo __Host-", async () => {
    const { cadastrar } = servidor();

    const { resposta } = await cadastrar();

    expect(resposta.status).toBe(201);
    expect(resposta.headers.get("set-cookie")).toMatch(/^__Host-sessao=[\w-]+;.*HttpOnly.*Secure.*SameSite=Lax/i);
  });

  it("com o cookie, o perfil vem com o CPF mascarado", async () => {
    const { chamar, cadastrar } = servidor();
    const { cookie } = await cadastrar();

    const perfil = await (await chamar("GET", "/api/participantes/eu", { cookie })).json();

    expect(perfil).toMatchObject({ nome: "Ana", documento: "***.982.247-**" });
  });

  it("sair apaga o cookie e encerra a sessão no servidor", async () => {
    const { chamar, cadastrar } = servidor();
    const { cookie } = await cadastrar();

    await chamar("DELETE", "/api/sessao", { cookie });

    expect((await chamar("GET", "/api/participantes/eu", { cookie })).status).toBe(401);
  });
});

describe("Controle de acesso", () => {
  it("sem sessão, inscrever responde 401 em Problem Details", async () => {
    const { chamar } = servidor();

    const resposta = await chamar("POST", "/api/inscricoes", { corpo: { eventoId: 1 } });

    expect(resposta.status).toBe(401);
    expect(await resposta.json()).toMatchObject({ status: 401, codigo: "nao_autenticado" });
  });

  it("participante não cria eventos (403)", async () => {
    const { chamar, cadastrar } = servidor();
    const { cookie } = await cadastrar();

    const resposta = await chamar("POST", "/api/admin/eventos", {
      cookie,
      corpo: { titulo: "X", descricao: "Y", inicio: "2027-05-10T09:00:00-03:00", local: "Z", capacidade: 10, status: "ativo" },
    });

    expect(resposta.status).toBe(403);
  });
});

describe("Defesas da borda", () => {
  it("bloqueia a 6ª tentativa de login no mesmo minuto (429)", async () => {
    const { chamar } = servidor();
    const tentar = () => chamar("POST", "/api/sessao", { corpo: { email: "x@exemplo.com", senha: "errada-123" }, cabecalhos: { "cf-connecting-ip": "203.0.113.9" } });
    for (let tentativa = 0; tentativa < 5; tentativa += 1) expect((await tentar()).status).toBe(401);

    expect((await tentar()).status).toBe(429);
  });

  it("recusa formulário enviado de outro site (CSRF)", async () => {
    const { api } = servidor();

    const resposta = await api.request(`${SITE}/api/contato`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", origin: "https://site-malicioso.exemplo" },
      body: "nome=a",
    });

    expect(resposta.status).toBe(403);
  });

  it("valida o corpo pelo contrato e responde 400 explicando o campo", async () => {
    const { chamar } = servidor();

    const resposta = await chamar("POST", "/api/inscricoes", { corpo: { eventoId: "abc" } });

    expect(resposta.status).toBe(400);
    expect(await resposta.json()).toMatchObject({ codigo: "validacao" });
  });

  it("não vaza detalhes de erros inesperados", async () => {
    const { chamar, memoria } = servidor();
    memoria.deps.eventos.listar = async () => {
      throw new Error("conexão recusada em 10.0.0.5:5432");
    };

    const resposta = await chamar("GET", "/api/eventos");

    expect(resposta.status).toBe(500);
    expect(JSON.stringify(await resposta.json())).not.toContain("10.0.0.5");
  });
});

describe("Notificação do Mercado Pago", () => {
  const assinar = (dataId: string, requestId: string, ts = "1735689600") => {
    const v1 = createHmac("sha256", SEGREDO).update(`id:${dataId};request-id:${requestId};ts:${ts};`).digest("hex");
    return { "x-signature": `ts=${ts},v1=${v1}`, "x-request-id": requestId };
  };

  it("recusa notificação sem assinatura válida", async () => {
    const { chamar } = servidor();

    const resposta = await chamar("POST", "/api/pagamentos/notificacoes?data.id=123&type=payment", { corpo: { type: "payment", data: { id: "123" } } });

    expect(resposta.status).toBe(401);
  });

  it("com assinatura válida, consulta o pagamento e confirma a inscrição", async () => {
    const { chamar, cadastrar, memoria, casos } = servidor();
    const evento = await memoria.deps.eventos.criar({
      slug: "pago", titulo: "Pago", descricao: "d", inicio: new Date("2027-04-01T10:00:00Z"), local: "Maceió", capacidade: 5, imagemUrl: null, precoCentavos: 3500, status: "ativo",
    });
    const { cookie } = await cadastrar();
    const { inscricao } = (await (await chamar("POST", "/api/inscricoes", { cookie, corpo: { eventoId: evento.id } })).json()) as { inscricao: { id: number } };
    memoria.gateway.registrarPagamento({ id: "777", situacao: "aprovado", inscricaoId: inscricao.id, valorCentavos: 3500, moeda: "BRL" });

    const resposta = await chamar("POST", "/api/pagamentos/notificacoes?data.id=777&type=payment", {
      corpo: { type: "payment", data: { id: "777" } },
      cabecalhos: assinar("777", "req-1"),
    });

    expect(await resposta.json()).toEqual({ resultado: "atualizado" });
    expect((await casos.eventos.consultarInscricao({ conta: { papel: "participante", id: 1 }, inscricaoId: inscricao.id })).status).toBe("confirmada");
  });
});

describe("Contrato OpenAPI", () => {
  it("publica o documento com as rotas da API", async () => {
    const { chamar } = servidor();

    const documento = (await (await chamar("GET", "/api/openapi.json")).json()) as { openapi: string; paths: Record<string, unknown> };

    expect(documento.openapi).toBe("3.1.0");
    expect(Object.keys(documento.paths)).toEqual(expect.arrayContaining(["/api/eventos", "/api/inscricoes", "/api/pagamentos/notificacoes"]));
  });
});
