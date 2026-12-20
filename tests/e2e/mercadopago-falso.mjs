// Servidor que imita a API do Mercado Pago nos testes E2E: o checkout "paga" e volta direto para o site.
import { createServer } from "node:http";

const porta = Number(process.env.PORTA_MP ?? 4010);
const site = process.env.URL_DO_SITE ?? "http://localhost:4321";
const preferencias = new Map();

createServer(async (requisicao, resposta) => {
  let corpo = "";
  for await (const pedaco of requisicao) corpo += pedaco;
  const responder = (status, dados) => {
    resposta.writeHead(status, { "content-type": "application/json" });
    resposta.end(JSON.stringify(dados));
  };
  if (requisicao.method === "POST" && requisicao.url === "/checkout/preferences") {
    const preferencia = JSON.parse(corpo);
    const id = `pref-${preferencias.size + 1}`;
    preferencias.set(id, preferencia);
    return responder(201, { id, init_point: `${site}/pagamento/retorno?external_reference=${preferencia.external_reference}&status=approved` });
  }
  if (requisicao.method === "GET" && requisicao.url === "/saude") return responder(200, { ok: true });
  responder(404, { message: "não simulado" });
}).listen(porta, () => console.log(`Mercado Pago falso em http://localhost:${porta}`));
