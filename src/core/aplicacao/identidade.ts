import { ErroDeDominio, conflito, invalido, naoEncontrado } from "../compartilhado/erros.ts";
import { telefone, textoObrigatorio } from "../compartilhado/texto.ts";
import { type TipoDocumento, criarDocumento } from "../dominio/documento.ts";
import { criarEmail } from "../dominio/email.ts";
import { exigirParticipante } from "./acesso.ts";
import type { Conta, Dependencias, Papel, Participante } from "./portas.ts";

const DURACAO_DA_SESSAO_MS: Record<Papel, number> = {
  participante: 7 * 24 * 60 * 60 * 1000,
  admin: 8 * 60 * 60 * 1000,
};
const VALIDADE_DO_LINK_MS = 60 * 60 * 1000;
const CREDENCIAIS_INVALIDAS = "E-mail ou senha inválidos.";
const CADASTRO_RECUSADO = "Não foi possível criar a conta com esses dados. Confira as informações ou recupere sua senha.";

export type DadosDeCadastro = {
  nome: string;
  email: string;
  tipoDocumento: TipoDocumento;
  documento: string;
  telefone: string;
  senha: string;
};

function senhaValida(senha: string): string {
  if (senha.length < 8) throw invalido("A senha deve ter pelo menos 8 caracteres.");
  if (senha.length > 128) throw invalido("A senha deve ter no máximo 128 caracteres.");
  return senha;
}

export function casosDeIdentidade(deps: Dependencias) {
  async function abrirSessao(conta: Conta) {
    const token = deps.tokens.gerar();
    const expiraEm = new Date(deps.relogio.agora().getTime() + DURACAO_DA_SESSAO_MS[conta.papel]);
    await deps.sessoes.criar({ tokenHash: await deps.tokens.resumir(token), conta, expiraEm });
    return { token, expiraEm, conta };
  }

  return {
    async cadastrar(dados: DadosDeCadastro) {
      const novo = {
        nome: textoObrigatorio(dados.nome, "Nome", 120),
        email: criarEmail(dados.email),
        documento: criarDocumento(dados.tipoDocumento, dados.documento),
        telefone: telefone(dados.telefone),
      };
      const senhaHash = await deps.senhas.gerarHash(senhaValida(dados.senha));
      const participante = await deps.participantes.criar({ ...novo, senhaHash }).catch((erro: unknown) => {
        // Mensagem genérica: não confirma se foi o e-mail ou o documento que já existia (OWASP A07).
        if (erro instanceof ErroDeDominio && erro.tipo === "conflito") throw conflito(CADASTRO_RECUSADO);
        throw erro;
      });
      deps.registro.info("participante_cadastrado", { participanteId: participante.id });
      return abrirSessao({ papel: "participante", id: participante.id });
    },

    async entrar({ email, senha, papel }: { email: string; senha: string; papel: Papel }) {
      const repositorio = papel === "admin" ? deps.administradores : deps.participantes;
      const credenciais = await repositorio.buscarCredenciais(email.trim().toLowerCase());
      const correta = await deps.senhas.conferir(senha, credenciais?.senhaHash ?? null);
      if (!credenciais || !correta) {
        deps.registro.aviso("login_recusado", { papel });
        throw new ErroDeDominio("nao_autenticado", CREDENCIAIS_INVALIDAS);
      }
      return abrirSessao({ papel, id: credenciais.id });
    },

    async sessaoAtual(token: string | undefined): Promise<Conta | null> {
      if (!token) return null;
      return deps.sessoes.buscar(await deps.tokens.resumir(token), deps.relogio.agora());
    },

    async sair(token: string | undefined): Promise<void> {
      if (token) await deps.sessoes.remover(await deps.tokens.resumir(token));
    },

    async perfil({ conta }: { conta: Conta | null }): Promise<Participante> {
      const participante = await deps.participantes.buscarPorId(exigirParticipante(conta));
      if (!participante) throw naoEncontrado("Participante não encontrado.");
      return participante;
    },

    async atualizarPerfil({ conta, nome, telefone: novoTelefone }: { conta: Conta | null; nome: string; telefone: string }) {
      const participanteId = exigirParticipante(conta);
      return deps.participantes.atualizarPerfil(participanteId, {
        nome: textoObrigatorio(nome, "Nome", 120),
        telefone: telefone(novoTelefone),
      });
    },

    async solicitarRedefinicao({ email }: { email: string }): Promise<void> {
      if (!deps.recursos.ativo("email_de_redefinicao")) {
        throw new ErroDeDominio("indisponivel", "A recuperação por e-mail está fora do ar. Fale com a gente pela página de contato.");
      }
      const credenciais = await deps.participantes.buscarCredenciais(email.trim().toLowerCase());
      if (!credenciais) return; // mesma resposta para e-mail desconhecido (anti-enumeração)
      const token = deps.tokens.gerar();
      const expiraEm = new Date(deps.relogio.agora().getTime() + VALIDADE_DO_LINK_MS);
      await deps.tokensDeRedefinicao.criar({ tokenHash: await deps.tokens.resumir(token), participanteId: credenciais.id, expiraEm });
      const link = `${deps.urlDoSite}/redefinir-senha?token=${encodeURIComponent(token)}`;
      await deps.mensageiro.enviar({
        para: email.trim().toLowerCase(),
        assunto: "Redefinição de senha — Remigio Eventos",
        texto: `Recebemos um pedido para redefinir sua senha.\n\nUse este link em até 1 hora:\n${link}\n\nSe não foi você, ignore este e-mail: sua senha continua a mesma.`,
      });
    },

    async redefinirSenha({ token, novaSenha }: { token: string; novaSenha: string }): Promise<void> {
      const senhaHash = await deps.senhas.gerarHash(senhaValida(novaSenha));
      const participanteId = await deps.tokensDeRedefinicao.consumir(await deps.tokens.resumir(token), deps.relogio.agora());
      if (participanteId === null) throw invalido("Link de redefinição inválido ou vencido. Peça um novo.");
      await deps.participantes.atualizarSenha(participanteId, senhaHash);
      await deps.sessoes.removerDaConta({ papel: "participante", id: participanteId });
      deps.registro.info("senha_redefinida", { participanteId });
    },
  };
}
