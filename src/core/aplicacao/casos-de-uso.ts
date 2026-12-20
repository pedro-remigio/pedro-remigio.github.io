import { casosDeAdministracao } from "./administracao.ts";
import { casosDeContato } from "./contato.ts";
import { casosDeEventos } from "./eventos.ts";
import { casosDeIdentidade } from "./identidade.ts";
import { casosDePagamentos } from "./pagamentos.ts";
import type { Dependencias } from "./portas.ts";

export function criarCasosDeUso(deps: Dependencias) {
  return {
    identidade: casosDeIdentidade(deps),
    eventos: casosDeEventos(deps),
    pagamentos: casosDePagamentos(deps),
    contato: casosDeContato(deps),
    administracao: casosDeAdministracao(deps),
  };
}

export type CasosDeUso = ReturnType<typeof criarCasosDeUso>;
