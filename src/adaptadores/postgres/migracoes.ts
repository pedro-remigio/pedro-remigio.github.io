import type { Banco } from "./banco.ts";

export type Migracao = { nome: string; sql: string };

/** Aplica, em ordem e uma vez só, as migrações ainda não registradas. Devolve os nomes aplicados. */
export async function migrar(banco: Banco, migracoes: Migracao[]): Promise<string[]> {
  await banco.consultar("create table if not exists migracoes (nome text primary key, aplicada_em timestamptz not null default now())");
  const aplicadas = new Set((await banco.consultar<{ nome: string }>("select nome from migracoes")).map((linha) => linha.nome));
  const pendentes = [...migracoes].sort((a, b) => a.nome.localeCompare(b.nome)).filter((migracao) => !aplicadas.has(migracao.nome));
  for (const migracao of pendentes) {
    await banco.emTransacao(async (transacao) => {
      await transacao.consultar(migracao.sql);
      await transacao.consultar("insert into migracoes (nome) values ($1)", [migracao.nome]);
    });
  }
  return pendentes.map((migracao) => migracao.nome);
}
