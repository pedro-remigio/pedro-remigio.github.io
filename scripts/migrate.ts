// Uso: DATABASE_URL=postgres://... npm run db:migrate   (o CI roda isto antes de cada deploy)
import { readdir, readFile } from "node:fs/promises";
import pg from "pg";
import { bancoComPool } from "../src/adaptadores/postgres/banco.ts";
import { migrar } from "../src/adaptadores/postgres/migracoes.ts";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Defina DATABASE_URL.");
const pasta = new URL("../migrations/", import.meta.url);
const arquivos = (await readdir(pasta)).filter((arquivo) => arquivo.endsWith(".sql"));
const migracoes = await Promise.all(arquivos.map(async (nome) => ({ nome, sql: await readFile(new URL(nome, pasta), "utf8") })));
const pool = new pg.Pool({ connectionString: url, max: 1 });
try {
  const aplicadas = await migrar(bancoComPool(pool), migracoes);
  console.log(aplicadas.length ? `Migrações aplicadas: ${aplicadas.join(", ")}` : "Banco já está atualizado.");
} finally {
  await pool.end();
}
