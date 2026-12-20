// Gera docs/openapi.json a partir do contrato da API (o mesmo servido em /api/openapi.json).
import { writeFile } from "node:fs/promises";
import { criarApi } from "../src/adaptadores/http/api.ts";
import { limitadorEmMemoria } from "../src/adaptadores/http/limitador.ts";
import { criarDependenciasEmMemoria } from "../src/adaptadores/memoria/index.ts";
import { criarCasosDeUso } from "../src/core/aplicacao/casos-de-uso.ts";

const memoria = criarDependenciasEmMemoria({ agora: new Date() });
const limitador = limitadorEmMemoria({ maximo: 1, janelaMs: 1 });
const api = criarApi({
  aplicacao: () => ({ casos: criarCasosDeUso(memoria.deps), registro: memoria.deps.registro, encerrar: async () => {} }),
  limitadores: { autenticacao: limitador, formularios: limitador },
  segredoDoWebhook: undefined,
  https: true,
  adiar: () => {},
});
const documento = await (await api.request("https://eventos.pedroremigio.com.br/api/openapi.json")).json();
await writeFile(new URL("../docs/openapi.json", import.meta.url), `${JSON.stringify(documento, null, 2)}\n`);
console.log("docs/openapi.json atualizado.");
