import { readdir, readFile } from "node:fs/promises";
import pg from "pg";
import { bancoComPool } from "../../src/adaptadores/postgres/banco.ts";
import { migrar } from "../../src/adaptadores/postgres/migracoes.ts";

export const URL_DE_TESTE = process.env.DATABASE_URL_TESTE ?? "postgres://postgres:postgres@localhost:5432/remigio_eventos_teste";

export async function lerMigracoes() {
  const pasta = new URL("../../migrations/", import.meta.url);
  const arquivos = (await readdir(pasta)).filter((arquivo) => arquivo.endsWith(".sql"));
  return Promise.all(arquivos.map(async (nome) => ({ nome, sql: await readFile(new URL(nome, pasta), "utf8") })));
}

/** Zera o schema e aplica as migrações: cada arquivo de teste começa de um banco limpo. */
export async function bancoLimpo() {
  const pool = new pg.Pool({ connectionString: URL_DE_TESTE, max: 25 });
  await pool.query("drop schema public cascade; create schema public;");
  const banco = bancoComPool(pool);
  await migrar(banco, await lerMigracoes());
  return { pool, banco };
}
