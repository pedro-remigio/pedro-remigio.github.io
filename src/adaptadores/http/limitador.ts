/** Limite de tentativas por chave (ex.: rota + IP), contra força bruta e spam (OWASP A07). */
export interface Limitador {
  permitir(chave: string): Promise<boolean>;
}

/** Janela fixa em memória: serve para testes e para o processo único do Docker local. */
export function limitadorEmMemoria({ maximo, janelaMs, agora = () => Date.now() }: { maximo: number; janelaMs: number; agora?: () => number }): Limitador {
  const janelas = new Map<string, { inicio: number; total: number }>();
  return {
    async permitir(chave) {
      const instante = agora();
      const janela = janelas.get(chave);
      if (!janela || instante - janela.inicio >= janelaMs) {
        janelas.set(chave, { inicio: instante, total: 1 });
        return true;
      }
      janela.total += 1;
      return janela.total <= maximo;
    },
  };
}

/** Binding de rate limiting da Cloudflare: contador compartilhado entre todas as instâncias do Worker. */
export function limitadorCloudflare(binding: { limit(opcoes: { key: string }): Promise<{ success: boolean }> }): Limitador {
  return { permitir: async (chave) => (await binding.limit({ key: chave })).success };
}
