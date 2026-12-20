import { describe, expect, it } from "vitest";
import { cenario } from "./testes/cenario.ts";

const NOVO_EVENTO = {
  titulo: "Tech Summit Nordeste",
  descricao: "Dois dias de palestras.",
  inicio: "2027-05-10T09:00:00-03:00",
  local: "Maceió",
  capacidade: 200,
  imagemUrl: "",
  preco: "",
  status: "ativo" as const,
};

describe("Administração de eventos", () => {
  it("cria evento com endereço amigável a partir do título", async () => {
    const { casos, admin } = cenario();

    const evento = await casos.administracao.salvarEvento({ conta: admin(), dados: NOVO_EVENTO });

    expect(evento.slug).toBe("tech-summit-nordeste");
  });

  it("gera outro endereço quando o título se repete", async () => {
    const { casos, admin } = cenario();
    const conta = admin();
    await casos.administracao.salvarEvento({ conta, dados: NOVO_EVENTO });

    const segundo = await casos.administracao.salvarEvento({ conta, dados: NOVO_EVENTO });

    expect(segundo.slug).toBe("tech-summit-nordeste-2");
  });

  it("não deixa participante administrar eventos", async () => {
    const { casos, novoParticipante } = cenario();

    await expect(casos.administracao.salvarEvento({ conta: await novoParticipante(), dados: NOVO_EVENTO })).rejects.toMatchObject({ tipo: "proibido" });
  });

  it("não remove evento com inscrições pagas, para não perder o histórico do pagamento", async () => {
    const { casos, admin, novoEvento, novoParticipante, memoria } = cenario();
    const evento = await novoEvento({ precoCentavos: 3500 });
    const { inscricao } = await casos.eventos.inscrever({ conta: await novoParticipante(), eventoId: evento.id });
    memoria.gateway.registrarPagamento({ id: "pg-1", situacao: "aprovado", inscricaoId: inscricao.id, valorCentavos: 3500, moeda: "BRL" });
    await casos.pagamentos.processarNotificacao("pg-1");

    await expect(casos.administracao.removerEvento({ conta: admin(), eventoId: evento.id })).rejects.toThrow("Este evento tem inscrições pagas. Mude o status para cancelado em vez de removê-lo.");
  });

  it("monta o relatório do evento com totais e valor arrecadado", async () => {
    const { casos, admin, novoEvento, novoParticipante, memoria } = cenario();
    const evento = await novoEvento({ precoCentavos: 3500 });
    const primeira = await casos.eventos.inscrever({ conta: await novoParticipante(), eventoId: evento.id });
    await casos.eventos.inscrever({ conta: await novoParticipante(), eventoId: evento.id });
    memoria.gateway.registrarPagamento({ id: "pg-1", situacao: "aprovado", inscricaoId: primeira.inscricao.id, valorCentavos: 3500, moeda: "BRL" });
    await casos.pagamentos.processarNotificacao("pg-1");

    const relatorio = await casos.administracao.relatorioDoEvento({ conta: admin(), eventoId: evento.id });

    expect(relatorio.totais).toEqual({ confirmadas: 1, pendentes: 1, canceladas: 0, arrecadadoCentavos: 3500 });
  });
});

describe("Mensagem de contato", () => {
  it("fica registrada e aparece no painel da organização", async () => {
    const { casos, admin } = cenario();

    await casos.contato.enviar({ nome: "Ana", email: "ana@exemplo.com", telefone: "82999990000", assunto: "Patrocínio", mensagem: "Quero patrocinar." });
    const painel = await casos.administracao.painel({ conta: admin() });

    expect(painel.mensagens).toHaveLength(1);
  });

  it("recusa mensagem vazia", async () => {
    const { casos } = cenario();

    await expect(casos.contato.enviar({ nome: "Ana", email: "ana@exemplo.com", telefone: "82999990000", assunto: "Oi", mensagem: " " })).rejects.toThrow("Preencha o campo Mensagem.");
  });
});
