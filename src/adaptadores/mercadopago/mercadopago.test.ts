import { describe, expect, it } from "vitest";
import { gatewayMercadoPago, verificarAssinatura } from "./mercadopago.ts";

function fetchFalso(resposta: unknown, status = 200) {
  const chamadas: { url: string; init: RequestInit }[] = [];
  const fetch = async (url: string | URL | Request, init: RequestInit = {}) => {
    chamadas.push({ url: String(url), init });
    return new Response(JSON.stringify(resposta), { status, headers: { "content-type": "application/json" } });
  };
  return { fetch: fetch as typeof globalThis.fetch, chamadas };
}

const configuracao = { accessToken: "APP_USR-teste", urlDoSite: "https://eventos.exemplo" };

describe("Checkout no Mercado Pago", () => {
  it("cria a preferência com valor em reais, referência da inscrição e endereço de notificação", async () => {
    const { fetch, chamadas } = fetchFalso({ id: "pref-1", init_point: "https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-1" }, 201);
    const gateway = gatewayMercadoPago({ ...configuracao, fetch });

    const { url } = await gateway.criarCheckout({
      inscricaoId: 42, titulo: "Inscrição: Campeonato", valorCentavos: 3500, emailDoPagador: "p@exemplo.com", expiraEm: new Date("2027-03-01T12:30:00Z"),
    });

    const corpo = JSON.parse(String(chamadas[0]?.init.body));
    expect(url).toBe("https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=pref-1");
    expect(corpo.items[0]).toMatchObject({ unit_price: 35, quantity: 1, currency_id: "BRL" });
    expect(corpo).toMatchObject({
      external_reference: "42",
      notification_url: "https://eventos.exemplo/api/pagamentos/notificacoes",
      expires: true,
      expiration_date_to: "2027-03-01T12:30:00.000Z",
      date_of_expiration: "2027-03-01T12:30:00.000Z",
    });
  });

  it("falha de forma clara quando o Mercado Pago recusa", async () => {
    const { fetch } = fetchFalso({ message: "invalid token" }, 401);

    await expect(gatewayMercadoPago({ ...configuracao, fetch }).criarCheckout({
      inscricaoId: 1, titulo: "x", valorCentavos: 100, emailDoPagador: "p@exemplo.com", expiraEm: new Date(),
    })).rejects.toMatchObject({ tipo: "indisponivel" });
  });
});

describe("Mercado Pago fora do ar", () => {
  it("vira erro de indisponibilidade, não erro interno", async () => {
    const fetch = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof globalThis.fetch;

    await expect(gatewayMercadoPago({ ...configuracao, fetch }).consultarPagamento("1")).rejects.toMatchObject({ tipo: "indisponivel" });
  });
});

describe("Consulta de pagamento", () => {
  it.each([
    ["approved", "aprovado"],
    ["in_process", "pendente"],
    ["rejected", "recusado"],
    ["refunded", "estornado"],
    ["charged_back", "estornado"],
  ])("traduz a situação %s para %s", async (status, situacao) => {
    const { fetch } = fetchFalso({ id: 987, status, external_reference: "42", transaction_amount: 35, currency_id: "BRL" });

    const pagamento = await gatewayMercadoPago({ ...configuracao, fetch }).consultarPagamento("987");

    expect(pagamento).toEqual({ id: "987", situacao, inscricaoId: 42, valorCentavos: 3500, moeda: "BRL" });
  });
});

describe("Assinatura da notificação", () => {
  const assinatura = "ts=1704908010,v1=f06b00e80a453febd07c08b9cb78b37e21b45c0e893a831e56b3709a85e6f03c";

  it("aceita a assinatura calculada com o segredo do painel", async () => {
    expect(await verificarAssinatura({ assinatura, requestId: "req-abc", dataId: "123456", segredo: "segredo-de-teste" })).toBe(true);
  });

  it("recusa quando o id do pagamento foi trocado", async () => {
    expect(await verificarAssinatura({ assinatura, requestId: "req-abc", dataId: "999999", segredo: "segredo-de-teste" })).toBe(false);
  });

  it("recusa quando não há assinatura", async () => {
    expect(await verificarAssinatura({ assinatura: null, requestId: "req-abc", dataId: "123456", segredo: "segredo-de-teste" })).toBe(false);
  });
});
