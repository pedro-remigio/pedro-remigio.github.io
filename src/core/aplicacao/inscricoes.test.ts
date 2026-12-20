import { describe, expect, it } from "vitest";
import { DURACAO_DA_RESERVA_MS } from "../dominio/inscricao.ts";
import { AGORA, cenario } from "./testes/cenario.ts";

describe("Inscrição em evento", () => {
  it("em evento gratuito fica confirmada na hora", async () => {
    const { casos, novoEvento, novoParticipante } = cenario();
    const evento = await novoEvento();

    const resultado = await casos.eventos.inscrever({ conta: await novoParticipante(), eventoId: evento.id });

    expect(resultado.inscricao.status).toBe("confirmada");
    expect(resultado.checkoutUrl).toBeNull();
  });

  it("em evento pago fica pendente, reserva a vaga por 30 minutos e devolve o checkout", async () => {
    const { casos, novoEvento, novoParticipante } = cenario();
    const evento = await novoEvento({ precoCentavos: 3500 });

    const resultado = await casos.eventos.inscrever({ conta: await novoParticipante(), eventoId: evento.id });

    expect(resultado.inscricao.status).toBe("pendente");
    expect(resultado.inscricao.reservadaAte).toEqual(new Date(AGORA.getTime() + DURACAO_DA_RESERVA_MS));
    expect(resultado.checkoutUrl).toMatch(/^https:\/\/checkout\.exemplo\/\d+$/);
  });

  it("recusa quando as vagas esgotaram", async () => {
    const { casos, novoEvento, novoParticipante } = cenario();
    const evento = await novoEvento({ capacidade: 1 });
    await casos.eventos.inscrever({ conta: await novoParticipante(), eventoId: evento.id });

    await expect(casos.eventos.inscrever({ conta: await novoParticipante(), eventoId: evento.id })).rejects.toThrow("As vagas deste evento esgotaram.");
  });

  it("libera a vaga quando a reserva de um pagamento não concluído vence", async () => {
    const { memoria, casos, novoEvento, novoParticipante } = cenario();
    const evento = await novoEvento({ capacidade: 1, precoCentavos: 3500 });
    await casos.eventos.inscrever({ conta: await novoParticipante(), eventoId: evento.id });

    memoria.relogio.avancar(DURACAO_DA_RESERVA_MS + 1);
    const resultado = await casos.eventos.inscrever({ conta: await novoParticipante(), eventoId: evento.id });

    expect(resultado.inscricao.status).toBe("pendente");
  });

  it("não deixa o mesmo participante se inscrever duas vezes", async () => {
    const { casos, novoEvento, novoParticipante } = cenario();
    const evento = await novoEvento();
    const conta = await novoParticipante();
    await casos.eventos.inscrever({ conta, eventoId: evento.id });

    await expect(casos.eventos.inscrever({ conta, eventoId: evento.id })).rejects.toThrow("Você já está inscrito neste evento.");
  });

  it("deixa tentar pagar de novo sem gastar outra vaga", async () => {
    const { casos, novoEvento, novoParticipante } = cenario();
    const evento = await novoEvento({ capacidade: 1, precoCentavos: 3500 });
    const conta = await novoParticipante();
    const primeira = await casos.eventos.inscrever({ conta, eventoId: evento.id });

    const segunda = await casos.eventos.inscrever({ conta, eventoId: evento.id });

    expect(segunda.inscricao.id).toBe(primeira.inscricao.id);
  });

  it("recusa evento encerrado", async () => {
    const { casos, novoEvento, novoParticipante } = cenario();
    const evento = await novoEvento({ status: "encerrado" });

    await expect(casos.eventos.inscrever({ conta: await novoParticipante(), eventoId: evento.id })).rejects.toThrow("As inscrições para este evento estão encerradas.");
  });

  it("recusa evento cuja data já passou, mesmo que ainda esteja ativo", async () => {
    const { casos, novoEvento, novoParticipante } = cenario();
    const evento = await novoEvento({ inicio: new Date("2027-02-01T10:00:00Z") });

    await expect(casos.eventos.inscrever({ conta: await novoParticipante(), eventoId: evento.id })).rejects.toThrow("Este evento já aconteceu.");
  });

  it("exige uma sessão de participante", async () => {
    const { casos, novoEvento } = cenario();
    const evento = await novoEvento();

    await expect(casos.eventos.inscrever({ conta: null, eventoId: evento.id })).rejects.toMatchObject({ tipo: "nao_autenticado" });
  });

  it("não cobra quando os pagamentos estão desligados", async () => {
    const { memoria, casos, novoEvento, novoParticipante } = cenario();
    memoria.recursos.desligar("pagamentos");
    const evento = await novoEvento({ precoCentavos: 3500 });

    await expect(casos.eventos.inscrever({ conta: await novoParticipante(), eventoId: evento.id })).rejects.toMatchObject({ tipo: "indisponivel" });
  });
});

describe("Cancelamento pelo participante", () => {
  it("cancela inscrição gratuita e libera a vaga", async () => {
    const { casos, novoEvento, novoParticipante } = cenario();
    const evento = await novoEvento({ capacidade: 1 });
    const conta = await novoParticipante();
    const { inscricao } = await casos.eventos.inscrever({ conta, eventoId: evento.id });

    await casos.eventos.cancelarInscricao({ conta, inscricaoId: inscricao.id });

    await expect(casos.eventos.inscrever({ conta: await novoParticipante(), eventoId: evento.id })).resolves.toBeTruthy();
  });

  it("não deixa cancelar a inscrição de outra pessoa", async () => {
    const { casos, novoEvento, novoParticipante } = cenario();
    const evento = await novoEvento();
    const { inscricao } = await casos.eventos.inscrever({ conta: await novoParticipante(), eventoId: evento.id });

    await expect(casos.eventos.cancelarInscricao({ conta: await novoParticipante(), inscricaoId: inscricao.id })).rejects.toMatchObject({ tipo: "nao_encontrado" });
  });
});

describe("Certificado", () => {
  it("é emitido para inscrição confirmada de evento encerrado", async () => {
    const { memoria, casos, novoEvento, novoParticipante } = cenario();
    const evento = await novoEvento();
    const conta = await novoParticipante();
    const { inscricao } = await casos.eventos.inscrever({ conta, eventoId: evento.id });
    await memoria.deps.eventos.atualizar(evento.id, { ...evento, status: "encerrado" });

    const certificado = await casos.eventos.emitirCertificado({ conta, inscricaoId: inscricao.id });

    expect(certificado).toMatchObject({ codigo: `INS-${String(inscricao.id).padStart(6, "0")}`, participante: expect.stringMatching(/^Participante \d+$/), evento: "Campeonato" });
  });

  it("não é emitido antes de o evento ser encerrado", async () => {
    const { casos, novoEvento, novoParticipante } = cenario();
    const evento = await novoEvento();
    const conta = await novoParticipante();
    const { inscricao } = await casos.eventos.inscrever({ conta, eventoId: evento.id });

    await expect(casos.eventos.emitirCertificado({ conta, inscricaoId: inscricao.id })).rejects.toThrow("O certificado fica disponível depois que o evento for encerrado.");
  });
});
