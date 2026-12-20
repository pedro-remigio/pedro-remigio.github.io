import { conflito, naoEncontrado } from "../../core/compartilhado/erros.ts";
import type { TipoDocumento } from "../../core/dominio/documento.ts";
import type { Evento, StatusEvento } from "../../core/dominio/evento.ts";
import type { Inscricao, StatusInscricao } from "../../core/dominio/inscricao.ts";
import type {
  Administradores,
  Eventos,
  Inscricoes,
  MensagensDeContato,
  Participante,
  Participantes,
  Senhas,
  Sessoes,
  TokensDeRedefinicao,
} from "../../core/aplicacao/portas.ts";
import type { Banco } from "./banco.ts";

type LinhaEvento = {
  id: number; slug: string; titulo: string; descricao: string; inicio: Date; local: string;
  capacidade: number; imagem_url: string | null; preco_centavos: number | null; status: StatusEvento;
};
type LinhaInscricao = {
  id: number; participante_id: number; evento_id: number; status: StatusInscricao; reservada_ate: Date | null;
  pagamento_id: string | null; valor_pago_centavos: number | null; criada_em: Date;
};
type LinhaParticipante = {
  id: number; nome: string; email: string; tipo_documento: TipoDocumento; documento: string; telefone: string; criado_em: Date;
};

const COLUNAS_EVENTO = "id, slug, titulo, descricao, inicio, local, capacidade, imagem_url, preco_centavos, status";
const COLUNAS_INSCRICAO = "id, participante_id, evento_id, status, reservada_ate, pagamento_id, valor_pago_centavos, criada_em";
const COLUNAS_PARTICIPANTE = "id, nome, email, tipo_documento, documento, telefone, criado_em";
/** Mesma regra de `ocupaVaga` no domínio, expressa em SQL para contar sem trazer as linhas. */
const OCUPA_VAGA = "(status = 'confirmada' or (status = 'pendente' and reservada_ate > $2))";
const VIOLACAO_DE_UNICIDADE = "23505";

const paraEvento = (linha: LinhaEvento): Evento => ({
  id: linha.id, slug: linha.slug, titulo: linha.titulo, descricao: linha.descricao, inicio: linha.inicio, local: linha.local,
  capacidade: linha.capacidade, imagemUrl: linha.imagem_url, precoCentavos: linha.preco_centavos, status: linha.status,
});

const paraInscricao = (linha: LinhaInscricao): Inscricao & { id: number } => ({
  id: linha.id, participanteId: linha.participante_id, eventoId: linha.evento_id, status: linha.status, reservadaAte: linha.reservada_ate,
  pagamentoId: linha.pagamento_id, valorPagoCentavos: linha.valor_pago_centavos, criadaEm: linha.criada_em,
});

const paraParticipante = (linha: LinhaParticipante): Participante => ({
  id: linha.id, nome: linha.nome, email: linha.email, documento: { tipo: linha.tipo_documento, numero: linha.documento },
  telefone: linha.telefone, criadoEm: linha.criado_em,
});

/** Prefixa colunas com o apelido da tabela e evita choque de nomes em joins: "e.id as e_id". */
const comPrefixo = (colunas: string, apelido: string) => colunas.split(", ").map((coluna) => `${apelido}.${coluna} as ${apelido}_${coluna}`).join(", ");
const semPrefixo = <T>(linha: Record<string, unknown>, apelido: string): T =>
  Object.fromEntries(Object.entries(linha).filter(([chave]) => chave.startsWith(`${apelido}_`)).map(([chave, valor]) => [chave.slice(apelido.length + 1), valor])) as T;

const ehViolacaoDeUnicidade = (erro: unknown) => (erro as { code?: string }).code === VIOLACAO_DE_UNICIDADE;

export function eventosNoPostgres(banco: Banco): Eventos {
  return {
    async listar(status) {
      const linhas = status
        ? await banco.consultar<LinhaEvento>(`select ${COLUNAS_EVENTO} from eventos where status = any($1) order by inicio`, [status])
        : await banco.consultar<LinhaEvento>(`select ${COLUNAS_EVENTO} from eventos order by inicio`);
      return linhas.map(paraEvento);
    },
    async buscarPorId(id) {
      const [linha] = await banco.consultar<LinhaEvento>(`select ${COLUNAS_EVENTO} from eventos where id = $1`, [id]);
      return linha ? paraEvento(linha) : null;
    },
    async buscarPorSlug(slug) {
      const [linha] = await banco.consultar<LinhaEvento>(`select ${COLUNAS_EVENTO} from eventos where slug = $1`, [slug]);
      return linha ? paraEvento(linha) : null;
    },
    async criar(dados) {
      try {
        const [linha] = await banco.consultar<LinhaEvento>(
          `insert into eventos (slug, titulo, descricao, inicio, local, capacidade, imagem_url, preco_centavos, status)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning ${COLUNAS_EVENTO}`,
          [dados.slug, dados.titulo, dados.descricao, dados.inicio, dados.local, dados.capacidade, dados.imagemUrl, dados.precoCentavos, dados.status],
        );
        return paraEvento(linha!);
      } catch (erro) {
        if (ehViolacaoDeUnicidade(erro)) throw conflito("Já existe um evento com esse endereço.");
        throw erro;
      }
    },
    async atualizar(id, dados) {
      const [linha] = await banco.consultar<LinhaEvento>(
        `update eventos set titulo = $2, descricao = $3, inicio = $4, local = $5, capacidade = $6, imagem_url = $7, preco_centavos = $8, status = $9
         where id = $1 returning ${COLUNAS_EVENTO}`,
        [id, dados.titulo, dados.descricao, dados.inicio, dados.local, dados.capacidade, dados.imagemUrl, dados.precoCentavos, dados.status],
      );
      if (!linha) throw naoEncontrado("Evento não encontrado.");
      return paraEvento(linha);
    },
    async remover(id) {
      await banco.consultar("delete from eventos where id = $1", [id]);
    },
    async contarVagasOcupadas(eventoId, agora) {
      const [linha] = await banco.consultar<{ total: number }>(`select count(*)::int as total from inscricoes where evento_id = $1 and ${OCUPA_VAGA}`, [eventoId, agora]);
      return linha?.total ?? 0;
    },
  };
}

export function inscricoesNoPostgres(banco: Banco): Inscricoes {
  return {
    async reservar(eventoId, participanteId, agora, decidir) {
      return banco.emTransacao(async (transacao) => {
        // "for update" trava a linha do evento: duas reservas simultâneas esperam uma pela outra e não estouram a capacidade.
        const [linhaEvento] = await transacao.consultar<LinhaEvento>(`select ${COLUNAS_EVENTO} from eventos where id = $1 for update`, [eventoId]);
        if (!linhaEvento) throw naoEncontrado("Evento não encontrado.");
        const [contagem] = await transacao.consultar<{ total: number }>(`select count(*)::int as total from inscricoes where evento_id = $1 and ${OCUPA_VAGA}`, [eventoId, agora]);
        const [linhaExistente] = await transacao.consultar<LinhaInscricao>(
          `select ${COLUNAS_INSCRICAO} from inscricoes where evento_id = $1 and participante_id = $2`,
          [eventoId, participanteId],
        );
        const decidida = decidir({ evento: paraEvento(linhaEvento), vagasOcupadas: contagem?.total ?? 0, existente: linhaExistente ? paraInscricao(linhaExistente) : null });
        const valores = [decidida.participanteId, decidida.eventoId, decidida.status, decidida.reservadaAte, decidida.pagamentoId, decidida.valorPagoCentavos];
        const [gravada] =
          decidida.id === null
            ? await transacao.consultar<LinhaInscricao>(
                `insert into inscricoes (participante_id, evento_id, status, reservada_ate, pagamento_id, valor_pago_centavos)
                 values ($1, $2, $3, $4, $5, $6) returning ${COLUNAS_INSCRICAO}`,
                valores,
              )
            : await transacao.consultar<LinhaInscricao>(
                `update inscricoes set status = $3, reservada_ate = $4, pagamento_id = $5, valor_pago_centavos = $6, atualizada_em = now()
                 where id = $7 returning ${COLUNAS_INSCRICAO}`,
                [...valores, decidida.id],
              );
        return paraInscricao(gravada!);
      });
    },
    async buscarPorId(id) {
      const [linha] = await banco.consultar<LinhaInscricao>(`select ${COLUNAS_INSCRICAO} from inscricoes where id = $1`, [id]);
      return linha ? paraInscricao(linha) : null;
    },
    async atualizar(inscricao) {
      await banco.consultar(
        "update inscricoes set status = $2, reservada_ate = $3, pagamento_id = $4, valor_pago_centavos = $5, atualizada_em = now() where id = $1",
        [inscricao.id, inscricao.status, inscricao.reservadaAte, inscricao.pagamentoId, inscricao.valorPagoCentavos],
      );
    },
    async listarDoParticipante(participanteId) {
      const linhas = await banco.consultar(
        `select ${comPrefixo(COLUNAS_INSCRICAO, "i")}, ${comPrefixo(COLUNAS_EVENTO, "e")}
         from inscricoes i join eventos e on e.id = i.evento_id where i.participante_id = $1 order by e.inicio desc`,
        [participanteId],
      );
      return linhas.map((linha) => ({ ...paraInscricao(semPrefixo(linha, "i")), evento: paraEvento(semPrefixo(linha, "e")) }));
    },
    async listarDoEvento(eventoId) {
      const linhas = await banco.consultar(
        `select ${comPrefixo(COLUNAS_INSCRICAO, "i")}, ${comPrefixo(COLUNAS_PARTICIPANTE, "p")}
         from inscricoes i join participantes p on p.id = i.participante_id where i.evento_id = $1 order by i.criada_em desc`,
        [eventoId],
      );
      return linhas.map((linha) => ({ ...paraInscricao(semPrefixo(linha, "i")), participante: paraParticipante(semPrefixo(linha, "p")) }));
    },
    async contarPagasConfirmadas(eventoId) {
      const [linha] = await banco.consultar<{ total: number }>(
        "select count(*)::int as total from inscricoes where evento_id = $1 and status = 'confirmada' and valor_pago_centavos is not null",
        [eventoId],
      );
      return linha?.total ?? 0;
    },
  };
}

export function participantesNoPostgres(banco: Banco): Participantes {
  return {
    async criar(dados) {
      try {
        const [linha] = await banco.consultar<LinhaParticipante>(
          `insert into participantes (nome, email, tipo_documento, documento, telefone, senha_hash)
           values ($1, $2, $3, $4, $5, $6) returning ${COLUNAS_PARTICIPANTE}`,
          [dados.nome, dados.email, dados.documento.tipo, dados.documento.numero, dados.telefone, dados.senhaHash],
        );
        return paraParticipante(linha!);
      } catch (erro) {
        if (ehViolacaoDeUnicidade(erro)) throw conflito("Não foi possível criar a conta com esses dados.");
        throw erro;
      }
    },
    async buscarPorId(id) {
      const [linha] = await banco.consultar<LinhaParticipante>(`select ${COLUNAS_PARTICIPANTE} from participantes where id = $1`, [id]);
      return linha ? paraParticipante(linha) : null;
    },
    async buscarCredenciais(email) {
      const [linha] = await banco.consultar<{ id: number; senha_hash: string }>("select id, senha_hash from participantes where email = $1", [email]);
      return linha ? { id: linha.id, senhaHash: linha.senha_hash } : null;
    },
    async atualizarPerfil(id, dados) {
      const [linha] = await banco.consultar<LinhaParticipante>(
        `update participantes set nome = $2, telefone = $3 where id = $1 returning ${COLUNAS_PARTICIPANTE}`,
        [id, dados.nome, dados.telefone],
      );
      if (!linha) throw naoEncontrado("Participante não encontrado.");
      return paraParticipante(linha);
    },
    async atualizarSenha(id, senhaHash) {
      await banco.consultar("update participantes set senha_hash = $2 where id = $1", [id, senhaHash]);
    },
    async listar() {
      return (await banco.consultar<LinhaParticipante>(`select ${COLUNAS_PARTICIPANTE} from participantes order by criado_em desc`)).map(paraParticipante);
    },
  };
}

export function administradoresNoPostgres(banco: Banco): Administradores {
  return {
    async buscarCredenciais(email) {
      const [linha] = await banco.consultar<{ id: number; senha_hash: string }>("select id, senha_hash from administradores where email = $1", [email]);
      return linha ? { id: linha.id, senhaHash: linha.senha_hash } : null;
    },
  };
}

export function sessoesNoPostgres(banco: Banco): Sessoes {
  return {
    async criar({ tokenHash, conta, expiraEm }) {
      await banco.consultar("insert into sessoes (token_hash, papel, conta_id, expira_em) values ($1, $2, $3, $4)", [tokenHash, conta.papel, conta.id, expiraEm]);
    },
    async buscar(tokenHash, agora) {
      const [linha] = await banco.consultar<{ papel: "participante" | "admin"; conta_id: number }>(
        "select papel, conta_id from sessoes where token_hash = $1 and expira_em > $2",
        [tokenHash, agora],
      );
      return linha ? { papel: linha.papel, id: linha.conta_id } : null;
    },
    async remover(tokenHash) {
      await banco.consultar("delete from sessoes where token_hash = $1", [tokenHash]);
    },
    async removerDaConta(conta) {
      await banco.consultar("delete from sessoes where papel = $1 and conta_id = $2", [conta.papel, conta.id]);
    },
  };
}

export function tokensDeRedefinicaoNoPostgres(banco: Banco): TokensDeRedefinicao {
  return {
    async criar({ tokenHash, participanteId, expiraEm }) {
      await banco.emTransacao(async (transacao) => {
        await transacao.consultar("update tokens_de_redefinicao set usado_em = now() where participante_id = $1 and usado_em is null", [participanteId]);
        await transacao.consultar("insert into tokens_de_redefinicao (token_hash, participante_id, expira_em) values ($1, $2, $3)", [tokenHash, participanteId, expiraEm]);
      });
    },
    async consumir(tokenHash, agora) {
      // Um único UPDATE marca e devolve: dois cliques simultâneos no link não usam o mesmo token duas vezes.
      const [linha] = await banco.consultar<{ participante_id: number }>(
        "update tokens_de_redefinicao set usado_em = now() where token_hash = $1 and usado_em is null and expira_em > $2 returning participante_id",
        [tokenHash, agora],
      );
      return linha?.participante_id ?? null;
    },
  };
}

export function mensagensDeContatoNoPostgres(banco: Banco): MensagensDeContato {
  return {
    async registrar(mensagem) {
      await banco.consultar(
        "insert into mensagens_de_contato (nome, email, telefone, assunto, mensagem) values ($1, $2, $3, $4, $5)",
        [mensagem.nome, mensagem.email, mensagem.telefone, mensagem.assunto, mensagem.mensagem],
      );
    },
    async listar() {
      const linhas = await banco.consultar<{ id: number; nome: string; email: string; telefone: string; assunto: string; mensagem: string; criada_em: Date }>(
        "select id, nome, email, telefone, assunto, mensagem, criada_em from mensagens_de_contato order by criada_em desc limit 200",
      );
      return linhas.map(({ criada_em, ...resto }) => ({ ...resto, criadaEm: criada_em }));
    },
  };
}

/** Hash bcrypt de referência para contas inexistentes: iguala o tempo de resposta (anti-enumeração). */
const HASH_DE_CONTA_INEXISTENTE = "$2a$12$52MXho0OM8A9SdXWv0VXF.h.THL03PeXwpId.srVP2mtqb7T82Iue";

/**
 * bcrypt calculado pelo pgcrypto, dentro do Postgres. No plano gratuito do Workers cada requisição
 * tem só 10 ms de CPU, pouco para um hash de senha; o tempo esperando o banco não conta. Ver ADR 0003.
 */
export function senhasNoPostgres(banco: Banco, custo = 12): Senhas {
  return {
    async gerarHash(senha) {
      const [linha] = await banco.consultar<{ hash: string }>("select crypt($1, gen_salt('bf', $2)) as hash", [senha, custo]);
      return linha!.hash;
    },
    async conferir(senha, hash) {
      const alvo = hash ?? HASH_DE_CONTA_INEXISTENTE;
      const [linha] = await banco.consultar<{ confere: boolean }>("select crypt($1, $2) = $2 as confere", [senha, alvo]);
      return hash !== null && linha?.confere === true;
    },
  };
}

export function repositoriosNoPostgres(banco: Banco) {
  return {
    eventos: eventosNoPostgres(banco),
    inscricoes: inscricoesNoPostgres(banco),
    participantes: participantesNoPostgres(banco),
    administradores: administradoresNoPostgres(banco),
    sessoes: sessoesNoPostgres(banco),
    tokensDeRedefinicao: tokensDeRedefinicaoNoPostgres(banco),
    mensagensDeContato: mensagensDeContatoNoPostgres(banco),
    senhas: senhasNoPostgres(banco),
  };
}
