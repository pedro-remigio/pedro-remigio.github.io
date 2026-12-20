import { describe, expect, it } from "vitest";
import { cenario } from "./testes/cenario.ts";

async function inscricaoPendente() {
  const contexto = cenario();
  const evento = await contexto.novoEvento({ precoCentavos: 3500 });
  const conta = await contexto.novoParticipante();
  const { inscricao } = await contexto.casos.eventos.inscrever({ conta, eventoId: evento.id });
  const pagar = (situacao: "aprovado" | "pendente" | "recusado" | "estornado", valorCentavos = 3500, id = "pg-1") => {
    contexto.memoria.gateway.registrarPagamento({ id, situacao, inscricaoId: inscricao.id, valorCentavos, moeda: "BRL" });
    return contexto.casos.pagamentos.processarNotificacao(id);
  };
  const situacao = async () => (await contexto.casos.eventos.consultarInscricao({ conta, inscricaoId: inscricao.id })).status;
  return { ...contexto, pagar, situacao };
}

describe("Notificação de pagamento", () => {
  it("confirma a inscrição quando o pagamento é aprovado no valor do preço", async () => {
    const { pagar, situacao } = await inscricaoPendente();

    await pagar("aprovado");

    expect(await situacao()).toBe("confirmada");
  });

  it("é idempotente: a mesma notificação duas vezes mantém a inscrição confirmada", async () => {
    const { pagar, situacao } = await inscricaoPendente();

    await pagar("aprovado");
    await pagar("aprovado");

    expect(await situacao()).toBe("confirmada");
  });

  it("não confirma pagamento com valor diferente do preço e registra um aviso", async () => {
    const { pagar, situacao, memoria } = await inscricaoPendente();

    await pagar("aprovado", 100);

    expect(await situacao()).toBe("pendente");
    expect(memoria.logs.some((log) => log.nivel === "aviso" && log.evento === "pagamento_divergente")).toBe(true);
  });

  it("cancela a inscrição pendente quando o pagamento é recusado", async () => {
    const { pagar, situacao } = await inscricaoPendente();

    await pagar("recusado");

    expect(await situacao()).toBe("cancelada");
  });

  it("cancela a inscrição confirmada quando o pagamento é estornado", async () => {
    const { pagar, situacao } = await inscricaoPendente();
    await pagar("aprovado");

    await pagar("estornado");

    expect(await situacao()).toBe("cancelada");
  });

  it("ignora pagamento de inscrição que não existe", async () => {
    const { casos, memoria } = cenario();
    memoria.gateway.registrarPagamento({ id: "pg-x", situacao: "aprovado", inscricaoId: 999, valorCentavos: 3500, moeda: "BRL" });

    await expect(casos.pagamentos.processarNotificacao("pg-x")).resolves.toBe("ignorado");
  });
});
