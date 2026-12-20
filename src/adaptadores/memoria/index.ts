/**
 * Adaptadores em memória para todas as portas. Servem aos testes de casos de uso e de HTTP:
 * mesmo contrato dos adaptadores reais, sem banco nem rede.
 */
import { conflito, naoEncontrado } from "../../core/compartilhado/erros.ts";
import type { Evento } from "../../core/dominio/evento.ts";
import { type Inscricao, type PagamentoConsultado, ocupaVaga } from "../../core/dominio/inscricao.ts";
import type {
  Conta,
  Dependencias,
  MensagemDeContato,
  NomeDoRecurso,
  Participante,
  PedidoDeCheckout,
} from "../../core/aplicacao/portas.ts";

type Gravada = Inscricao & { id: number };

export function criarDependenciasEmMemoria({ agora }: { agora: Date }) {
  let instante = agora.getTime();
  const sequencias = { evento: 0, inscricao: 0, participante: 0, mensagem: 0 };
  const eventos = new Map<number, Evento>();
  const inscricoes = new Map<number, Gravada>();
  const participantes = new Map<number, Participante & { senhaHash: string }>();
  const administradores = new Map<string, { id: number; senhaHash: string }>();
  const sessoes = new Map<string, { conta: Conta; expiraEm: Date }>();
  const tokensDeRedefinicao = new Map<string, { participanteId: number; expiraEm: Date; usado: boolean }>();
  const mensagens: (MensagemDeContato & { id: number; criadaEm: Date })[] = [];
  const recursosDesligados = new Set<NomeDoRecurso>();
  const checkouts: PedidoDeCheckout[] = [];
  const pagamentos = new Map<string, PagamentoConsultado>();
  const emailsEnviados: { para: string; assunto: string; texto: string }[] = [];
  const logs: { nivel: string; evento: string; dados?: Record<string, unknown> }[] = [];

  const relogio = { agora: () => new Date(instante), avancar: (ms: number) => void (instante += ms) };
  const semSenha = ({ senhaHash: _senhaHash, ...participante }: Participante & { senhaHash: string }): Participante => participante;
  const comEvento = (inscricao: Gravada) => ({ ...inscricao, evento: eventos.get(inscricao.eventoId)! });

  const deps: Dependencias = {
    eventos: {
      async listar(status) {
        return [...eventos.values()].filter((evento) => !status || status.includes(evento.status)).sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
      },
      async buscarPorId(id) {
        return eventos.get(id) ?? null;
      },
      async buscarPorSlug(slug) {
        return [...eventos.values()].find((evento) => evento.slug === slug) ?? null;
      },
      async criar(dados) {
        if ([...eventos.values()].some((evento) => evento.slug === dados.slug)) throw conflito("Já existe um evento com esse endereço.");
        const evento = { ...dados, id: ++sequencias.evento };
        eventos.set(evento.id, evento);
        return evento;
      },
      async atualizar(id, dados) {
        const atual = eventos.get(id);
        if (!atual) throw naoEncontrado("Evento não encontrado.");
        const evento = { ...atual, ...dados, id, slug: atual.slug };
        eventos.set(id, evento);
        return evento;
      },
      async remover(id) {
        for (const [chave, inscricao] of inscricoes) if (inscricao.eventoId === id) inscricoes.delete(chave);
        eventos.delete(id);
      },
      async contarVagasOcupadas(eventoId, momento) {
        return [...inscricoes.values()].filter((inscricao) => inscricao.eventoId === eventoId && ocupaVaga(inscricao, momento)).length;
      },
    },

    inscricoes: {
      async reservar(eventoId, participanteId, momento, decidir) {
        const evento = eventos.get(eventoId);
        if (!evento) throw naoEncontrado("Evento não encontrado.");
        const existente = [...inscricoes.values()].find((inscricao) => inscricao.eventoId === eventoId && inscricao.participanteId === participanteId) ?? null;
        const vagasOcupadas = await deps.eventos.contarVagasOcupadas(eventoId, momento);
        const decidida = decidir({ evento, vagasOcupadas, existente });
        const gravada = { ...decidida, id: decidida.id ?? ++sequencias.inscricao };
        inscricoes.set(gravada.id, gravada);
        return gravada;
      },
      async buscarPorId(id) {
        return inscricoes.get(id) ?? null;
      },
      async atualizar(inscricao) {
        inscricoes.set(inscricao.id, inscricao);
      },
      async listarDoParticipante(participanteId) {
        return [...inscricoes.values()].filter((inscricao) => inscricao.participanteId === participanteId).map(comEvento);
      },
      async listarDoEvento(eventoId) {
        return [...inscricoes.values()]
          .filter((inscricao) => inscricao.eventoId === eventoId)
          .map((inscricao) => ({ ...inscricao, participante: semSenha(participantes.get(inscricao.participanteId)!) }));
      },
      async contarPagasConfirmadas(eventoId) {
        return [...inscricoes.values()].filter((inscricao) => inscricao.eventoId === eventoId && inscricao.status === "confirmada" && inscricao.valorPagoCentavos !== null).length;
      },
    },

    participantes: {
      async criar(dados) {
        const repetido = [...participantes.values()].some((p) => p.email === dados.email || p.documento.numero === dados.documento.numero);
        if (repetido) throw conflito("Não foi possível criar a conta com esses dados.");
        const participante = { ...dados, id: ++sequencias.participante, criadoEm: relogio.agora() };
        participantes.set(participante.id, participante);
        return semSenha(participante);
      },
      async buscarPorId(id) {
        const participante = participantes.get(id);
        return participante ? semSenha(participante) : null;
      },
      async buscarCredenciais(email) {
        const participante = [...participantes.values()].find((p) => p.email === email);
        return participante ? { id: participante.id, senhaHash: participante.senhaHash } : null;
      },
      async atualizarPerfil(id, dados) {
        const participante = { ...participantes.get(id)!, ...dados };
        participantes.set(id, participante);
        return semSenha(participante);
      },
      async atualizarSenha(id, senhaHash) {
        participantes.set(id, { ...participantes.get(id)!, senhaHash });
      },
      async listar() {
        return [...participantes.values()].map(semSenha);
      },
    },

    administradores: {
      async buscarCredenciais(email) {
        return administradores.get(email) ?? null;
      },
    },

    sessoes: {
      async criar({ tokenHash, conta, expiraEm }) {
        sessoes.set(tokenHash, { conta, expiraEm });
      },
      async buscar(tokenHash, momento) {
        const sessao = sessoes.get(tokenHash);
        return sessao && sessao.expiraEm > momento ? sessao.conta : null;
      },
      async remover(tokenHash) {
        sessoes.delete(tokenHash);
      },
      async removerDaConta(conta) {
        for (const [chave, sessao] of sessoes) if (sessao.conta.papel === conta.papel && sessao.conta.id === conta.id) sessoes.delete(chave);
      },
    },

    tokensDeRedefinicao: {
      async criar({ tokenHash, participanteId, expiraEm }) {
        for (const token of tokensDeRedefinicao.values()) if (token.participanteId === participanteId) token.usado = true;
        tokensDeRedefinicao.set(tokenHash, { participanteId, expiraEm, usado: false });
      },
      async consumir(tokenHash, momento) {
        const token = tokensDeRedefinicao.get(tokenHash);
        if (!token || token.usado || token.expiraEm <= momento) return null;
        token.usado = true;
        return token.participanteId;
      },
    },

    mensagensDeContato: {
      async registrar(mensagem) {
        mensagens.push({ ...mensagem, id: ++sequencias.mensagem, criadaEm: relogio.agora() });
      },
      async listar() {
        return [...mensagens].reverse();
      },
    },

    senhas: {
      async gerarHash(senha) {
        return `hash:${senha}`;
      },
      async conferir(senha, hash) {
        return hash === `hash:${senha}`;
      },
    },

    tokens: {
      gerar: () => crypto.randomUUID(),
      resumir: async (token) => `resumo:${token}`,
    },

    relogio,

    mensageiro: {
      async enviar(email) {
        emailsEnviados.push(email);
      },
    },

    gateway: {
      async criarCheckout(pedido) {
        checkouts.push(pedido);
        return { url: `https://checkout.exemplo/${pedido.inscricaoId}` };
      },
      async consultarPagamento(pagamentoId) {
        const pagamento = pagamentos.get(pagamentoId);
        if (!pagamento) throw naoEncontrado("Pagamento não encontrado.");
        return pagamento;
      },
    },

    recursos: {
      ativo: (nome) => !recursosDesligados.has(nome),
    },

    registro: {
      info: (evento, dados) => void logs.push({ nivel: "info", evento, dados }),
      aviso: (evento, dados) => void logs.push({ nivel: "aviso", evento, dados }),
      erro: (evento, dados) => void logs.push({ nivel: "erro", evento, dados }),
    },

    urlDoSite: "https://eventos.exemplo",
  };

  return {
    deps,
    relogio,
    recursos: { desligar: (nome: NomeDoRecurso) => void recursosDesligados.add(nome) },
    gateway: { checkouts, registrarPagamento: (pagamento: PagamentoConsultado) => void pagamentos.set(pagamento.id, pagamento) },
    emailsEnviados,
    logs,
    adicionarAdministrador: (email: string, senhaHash: string) => void administradores.set(email, { id: administradores.size + 1, senhaHash }),
  };
}

export type Memoria = ReturnType<typeof criarDependenciasEmMemoria>;
