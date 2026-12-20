import { describe, expect, it } from "vitest";
import { cenario } from "./testes/cenario.ts";

const CADASTRO = {
  nome: "Pedro Remigio",
  email: "Pedro@Exemplo.com",
  tipoDocumento: "cpf" as const,
  documento: "529.982.247-25",
  telefone: "(82) 99999-0000",
  senha: "uma-senha-boa",
};

describe("Cadastro de participante", () => {
  it("cria a conta e já abre uma sessão", async () => {
    const { casos } = cenario();

    const { token } = await casos.identidade.cadastrar(CADASTRO);

    expect(await casos.identidade.sessaoAtual(token)).toMatchObject({ papel: "participante" });
  });

  it("responde de forma genérica quando o e-mail já existe, sem confirmar que ele está cadastrado", async () => {
    const { casos } = cenario();
    await casos.identidade.cadastrar(CADASTRO);

    await expect(casos.identidade.cadastrar({ ...CADASTRO, documento: "111.444.777-35" })).rejects.toThrow("Não foi possível criar a conta com esses dados.");
  });

  it("recusa senha com menos de 8 caracteres", async () => {
    const { casos } = cenario();

    await expect(casos.identidade.cadastrar({ ...CADASTRO, senha: "curta" })).rejects.toThrow("A senha deve ter pelo menos 8 caracteres.");
  });
});

describe("Entrar e sair", () => {
  it("abre sessão com e-mail e senha corretos, ignorando maiúsculas no e-mail", async () => {
    const { casos } = cenario();
    await casos.identidade.cadastrar(CADASTRO);

    const { token } = await casos.identidade.entrar({ email: "PEDRO@exemplo.com", senha: CADASTRO.senha, papel: "participante" });

    expect(await casos.identidade.sessaoAtual(token)).toMatchObject({ papel: "participante" });
  });

  it("usa a mesma mensagem para senha errada e para e-mail que não existe", async () => {
    const { casos } = cenario();
    await casos.identidade.cadastrar(CADASTRO);

    await expect(casos.identidade.entrar({ email: CADASTRO.email, senha: "errada-123", papel: "participante" })).rejects.toThrow("E-mail ou senha inválidos.");
    await expect(casos.identidade.entrar({ email: "ninguem@exemplo.com", senha: "errada-123", papel: "participante" })).rejects.toThrow("E-mail ou senha inválidos.");
  });

  it("encerra a sessão ao sair", async () => {
    const { casos } = cenario();
    const { token } = await casos.identidade.cadastrar(CADASTRO);

    await casos.identidade.sair(token);

    expect(await casos.identidade.sessaoAtual(token)).toBeNull();
  });

  it("expira a sessão depois do prazo", async () => {
    const { casos, memoria } = cenario();
    const { token } = await casos.identidade.cadastrar(CADASTRO);

    memoria.relogio.avancar(8 * 24 * 60 * 60 * 1000);

    expect(await casos.identidade.sessaoAtual(token)).toBeNull();
  });

  it("abre sessão de administrador só para contas de administrador", async () => {
    const { casos, admin } = cenario();
    admin();

    const { token } = await casos.identidade.entrar({ email: "admin@exemplo.com", senha: "senha-do-admin-123", papel: "admin" });

    expect(await casos.identidade.sessaoAtual(token)).toMatchObject({ papel: "admin" });
  });
});

describe("Redefinição de senha", () => {
  it("envia o link por e-mail e a nova senha passa a valer", async () => {
    const { casos, memoria } = cenario();
    await casos.identidade.cadastrar(CADASTRO);

    await casos.identidade.solicitarRedefinicao({ email: CADASTRO.email });
    const link = memoria.emailsEnviados[0]?.texto.match(/https:\/\/\S+/)?.[0] ?? "";
    const token = new URL(link).searchParams.get("token") ?? "";
    await casos.identidade.redefinirSenha({ token, novaSenha: "outra-senha-boa" });

    await expect(casos.identidade.entrar({ email: CADASTRO.email, senha: "outra-senha-boa", papel: "participante" })).resolves.toBeTruthy();
  });

  it("não envia nada para e-mail desconhecido, mas responde igual", async () => {
    const { casos, memoria } = cenario();

    await expect(casos.identidade.solicitarRedefinicao({ email: "ninguem@exemplo.com" })).resolves.toBeUndefined();
    expect(memoria.emailsEnviados).toHaveLength(0);
  });

  it("não aceita o mesmo link duas vezes", async () => {
    const { casos, memoria } = cenario();
    await casos.identidade.cadastrar(CADASTRO);
    await casos.identidade.solicitarRedefinicao({ email: CADASTRO.email });
    const token = new URL(memoria.emailsEnviados[0]?.texto.match(/https:\/\/\S+/)?.[0] ?? "").searchParams.get("token") ?? "";
    await casos.identidade.redefinirSenha({ token, novaSenha: "outra-senha-boa" });

    await expect(casos.identidade.redefinirSenha({ token, novaSenha: "mais-uma-senha" })).rejects.toThrow("Link de redefinição inválido ou vencido.");
  });

  it("encerra as sessões abertas quando a senha muda", async () => {
    const { casos, memoria } = cenario();
    const { token: sessao } = await casos.identidade.cadastrar(CADASTRO);
    await casos.identidade.solicitarRedefinicao({ email: CADASTRO.email });
    const token = new URL(memoria.emailsEnviados[0]?.texto.match(/https:\/\/\S+/)?.[0] ?? "").searchParams.get("token") ?? "";

    await casos.identidade.redefinirSenha({ token, novaSenha: "outra-senha-boa" });

    expect(await casos.identidade.sessaoAtual(sessao)).toBeNull();
  });
});

describe("Perfil", () => {
  it("atualiza nome e telefone", async () => {
    const { casos } = cenario();
    const { token } = await casos.identidade.cadastrar(CADASTRO);
    const conta = await casos.identidade.sessaoAtual(token);

    const perfil = await casos.identidade.atualizarPerfil({ conta, nome: "Pedro R.", telefone: "82988887777" });

    expect(perfil).toMatchObject({ nome: "Pedro R.", telefone: "82988887777", email: "pedro@exemplo.com" });
  });
});
