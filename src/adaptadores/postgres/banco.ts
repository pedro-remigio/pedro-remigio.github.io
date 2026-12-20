import pg from "pg";

/** O mínimo que os repositórios precisam do banco. Implementado sobre `pg` (Pool no Node, Client por requisição no Workers). */
export interface Banco {
  consultar<Linha = Record<string, unknown>>(sql: string, parametros?: unknown[]): Promise<Linha[]>;
  emTransacao<T>(operacao: (banco: Banco) => Promise<T>): Promise<T>;
}

type Executor = { query: (sql: string, parametros?: unknown[]) => Promise<{ rows: unknown[] }> };

function sobre(executor: Executor, transacao: <T>(operacao: (banco: Banco) => Promise<T>) => Promise<T>): Banco {
  return {
    async consultar<Linha>(sql: string, parametros: unknown[] = []) {
      return (await executor.query(sql, parametros)).rows as Linha[];
    },
    emTransacao: transacao,
  };
}

async function transacaoNoCliente<T>(cliente: Executor, operacao: (banco: Banco) => Promise<T>): Promise<T> {
  // Dentro de uma transação, pedir outra transação só reaproveita a mesma (sem savepoints).
  const dentro: Banco = sobre(cliente, (interna) => interna(dentro));
  await cliente.query("begin");
  try {
    const resultado = await operacao(dentro);
    await cliente.query("commit");
    return resultado;
  } catch (erro) {
    await cliente.query("rollback");
    throw erro;
  }
}

/** Pool de conexões: processo Node de longa duração (testes, scripts, Docker). */
export function bancoComPool(pool: pg.Pool): Banco {
  return sobre(pool, async (operacao) => {
    const cliente = await pool.connect();
    try {
      return await transacaoNoCliente(cliente, operacao);
    } finally {
      cliente.release();
    }
  });
}

/**
 * Uma conexão por requisição, aberta só no primeiro uso (páginas que não tocam no banco não pagam por ela).
 * No Workers o pooling de verdade fica no Hyperdrive.
 */
export function bancoPorRequisicao(connectionString: string): Banco & { encerrar(): Promise<void> } {
  let cliente: pg.Client | null = null;
  const conectar = async () => {
    if (!cliente) {
      cliente = new pg.Client({ connectionString });
      await cliente.connect();
    }
    return cliente;
  };
  const executor: Executor = { query: async (sql, parametros) => (await conectar()).query(sql, parametros) };
  return {
    ...sobre(executor, async (operacao) => transacaoNoCliente(await conectar(), operacao)),
    async encerrar() {
      await cliente?.end();
    },
  };
}
