import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type pg from "pg";
import { criarDependenciasEmMemoria } from "../../src/adaptadores/memoria/index.ts";
import { tokensWebCrypto } from "../../src/adaptadores/cripto/tokens.ts";
import type { Banco } from "../../src/adaptadores/postgres/banco.ts";
import { migrar } from "../../src/adaptadores/postgres/migracoes.ts";
import { repositoriosNoPostgres, senhasNoPostgres } from "../../src/adaptadores/postgres/repositorios.ts";
import { criarCasosDeUso } from "../../src/core/aplicacao/casos-de-uso.ts";
import { DURACAO_DA_RESERVA_MS } from "../../src/core/dominio/inscricao.ts";
import { bancoLimpo, lerMigracoes } from "./banco-de-teste.ts";

const AGORA = new Date("2027-03-01T12:00:00Z");
let pool: pg.Pool;
let banco: Banco;

beforeAll(async () => {
  ({ pool, banco } = await bancoLimpo());
});
afterAll(async () => {
  await pool.end();
});

/** A aplicação inteira com os repositórios reais do Postgres (o resto em memória). */
function aplicacao() {
  const memoria = criarDependenciasEmMemoria({ agora: AGORA });
  const deps = { ...memoria.deps, ...repositoriosNoPostgres(banco), senhas: senhasNoPostgres(banco, 4), tokens: tokensWebCrypto };
  return { memoria, casos: criarCasosDeUso(deps), deps };
}

let contador = 0;
async function novoParticipante(casos: ReturnType<typeof aplicacao>["casos"]) {
  contador += 1;
  const { conta } = await casos.identidade.cadastrar({
    nome: `Pessoa ${contador}`,
    email: `pessoa${contador}@exemplo.com`,
    tipoDocumento: "passaporte",
    documento: `XY${String(contador).padStart(6, "0")}`,
    telefone: "82999990000",
    senha: "senha-de-teste",
  });
  return conta;
}

describe("Migrações", () => {
  it("rodar de novo não aplica nada", async () => {
    expect(await migrar(banco, await lerMigracoes())).toEqual([]);
  });
});

describe("Senhas com pgcrypto", () => {
  it("gera bcrypt e confere só a senha certa", async () => {
    const senhas = senhasNoPostgres(banco, 4);
    const hash = await senhas.gerarHash("minha-senha");

    expect(hash).toMatch(/^\$2a\$04\$/);
    expect(await senhas.conferir("minha-senha", hash)).toBe(true);
    expect(await senhas.conferir("outra", hash)).toBe(false);
    expect(await senhas.conferir("minha-senha", null)).toBe(false);
  });
});

describe("Fluxo completo sobre o Postgres", () => {
  it("cadastra, entra, se inscreve e lista as próprias inscrições", async () => {
    const { casos, deps } = aplicacao();
    const conta = await novoParticipante(casos);
    const evento = await deps.eventos.criar({
      slug: "fluxo", titulo: "Fluxo", descricao: "d", inicio: new Date("2027-04-01T10:00:00Z"), local: "Maceió",
      capacidade: 10, imagemUrl: null, precoCentavos: null, status: "ativo",
    });

    await casos.eventos.inscrever({ conta, eventoId: evento.id });
    const inscricoes = await casos.eventos.minhasInscricoes({ conta });

    expect(inscricoes).toHaveLength(1);
    expect(inscricoes[0]).toMatchObject({ status: "confirmada", evento: { titulo: "Fluxo" } });
  });

  it("recusa cadastro com documento repetido com a mensagem genérica", async () => {
    const { casos } = aplicacao();
    await casos.identidade.cadastrar({ nome: "A", email: "unico1@exemplo.com", tipoDocumento: "passaporte", documento: "ZZ123456", telefone: "82999990000", senha: "senha-de-teste" });

    await expect(
      casos.identidade.cadastrar({ nome: "B", email: "unico2@exemplo.com", tipoDocumento: "passaporte", documento: "ZZ123456", telefone: "82999990000", senha: "senha-de-teste" }),
    ).rejects.toThrow("Não foi possível criar a conta com esses dados.");
  });
});

describe("Corrida por vagas", () => {
  it("com 20 inscrições ao mesmo tempo num evento de 5 vagas, exatamente 5 entram", async () => {
    const { casos, deps } = aplicacao();
    const evento = await deps.eventos.criar({
      slug: "corrida", titulo: "Corrida", descricao: "d", inicio: new Date("2027-04-01T10:00:00Z"), local: "Maceió",
      capacidade: 5, imagemUrl: null, precoCentavos: null, status: "ativo",
    });
    const contas = await Promise.all(Array.from({ length: 20 }, () => novoParticipante(casos)));

    const resultados = await Promise.allSettled(contas.map((conta) => casos.eventos.inscrever({ conta, eventoId: evento.id })));

    expect(resultados.filter((resultado) => resultado.status === "fulfilled")).toHaveLength(5);
    expect(await deps.eventos.contarVagasOcupadas(evento.id, AGORA)).toBe(5);
  });

  it("deixa de contar a vaga de uma reserva vencida", async () => {
    const { casos, deps } = aplicacao();
    const evento = await deps.eventos.criar({
      slug: "reserva", titulo: "Reserva", descricao: "d", inicio: new Date("2027-04-01T10:00:00Z"), local: "Maceió",
      capacidade: 5, imagemUrl: null, precoCentavos: 3500, status: "ativo",
    });
    await casos.eventos.inscrever({ conta: await novoParticipante(casos), eventoId: evento.id });

    expect(await deps.eventos.contarVagasOcupadas(evento.id, AGORA)).toBe(1);
    expect(await deps.eventos.contarVagasOcupadas(evento.id, new Date(AGORA.getTime() + DURACAO_DA_RESERVA_MS + 1))).toBe(0);
  });
});

describe("Link de redefinição", () => {
  it("dois cliques simultâneos não usam o mesmo token duas vezes", async () => {
    const { deps } = aplicacao();
    const participante = await deps.participantes.criar({
      nome: "R", email: "redefinir@exemplo.com", documento: { tipo: "passaporte", numero: "RD123456" }, telefone: "82999990000", senhaHash: "x",
    });
    await deps.tokensDeRedefinicao.criar({ tokenHash: "abc", participanteId: participante.id, expiraEm: new Date(AGORA.getTime() + 3_600_000) });

    const usos = await Promise.all([deps.tokensDeRedefinicao.consumir("abc", AGORA), deps.tokensDeRedefinicao.consumir("abc", AGORA)]);

    expect(usos.filter((uso) => uso !== null)).toHaveLength(1);
  });
});
