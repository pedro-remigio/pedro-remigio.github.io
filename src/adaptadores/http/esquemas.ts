/**
 * Contrato da API (API-first): estes esquemas validam a entrada, tipam as respostas
 * e geram o documento OpenAPI 3.1 servido em /api/openapi.json.
 */
import { z } from "@hono/zod-openapi";
import { mascararDocumento } from "../../core/dominio/documento.ts";
import type { Evento } from "../../core/dominio/evento.ts";
import type { Inscricao } from "../../core/dominio/inscricao.ts";
import type { Participante } from "../../core/aplicacao/portas.ts";

const dataHora = z.iso.datetime({ offset: true }).openapi({ example: "2027-04-01T19:00:00.000Z" });

export const ProblemaJson = z
  .object({
    type: z.string(),
    title: z.string(),
    status: z.number().int(),
    detail: z.string(),
    codigo: z.string().openapi({ example: "regra_de_negocio" }),
  })
  .openapi("Problema");

export const EventoJson = z
  .object({
    id: z.number().int(),
    slug: z.string().openapi({ example: "campeonato-de-lol-maceio" }),
    titulo: z.string(),
    descricao: z.string(),
    inicio: dataHora,
    local: z.string(),
    capacidade: z.number().int(),
    imagemUrl: z.url().nullable(),
    precoCentavos: z.number().int().nullable().openapi({ description: "null = gratuito", example: 3500 }),
    status: z.enum(["ativo", "encerrado", "cancelado"]),
  })
  .openapi("Evento");

export const InscricaoJson = z
  .object({
    id: z.number().int(),
    eventoId: z.number().int(),
    status: z.enum(["confirmada", "pendente", "cancelada"]),
    reservadaAte: dataHora.nullable(),
    valorPagoCentavos: z.number().int().nullable(),
    criadaEm: dataHora,
  })
  .openapi("Inscricao");

export const InscricaoComEventoJson = InscricaoJson.extend({ evento: EventoJson }).openapi("InscricaoComEvento");

export const ParticipanteJson = z
  .object({
    id: z.number().int(),
    nome: z.string(),
    email: z.email(),
    tipoDocumento: z.enum(["cpf", "passaporte"]),
    documento: z.string().openapi({ description: "Mascarado fora do relatório do evento", example: "***.982.247-**" }),
    telefone: z.string(),
  })
  .openapi("Participante");

export const ContaJson = z.object({ papel: z.enum(["participante", "admin"]), id: z.number().int() }).openapi("Conta");

export const EntradaDeCadastro = z
  .object({
    nome: z.string().max(120),
    email: z.string().max(254),
    tipoDocumento: z.enum(["cpf", "passaporte"]).default("cpf"),
    documento: z.string().max(20),
    telefone: z.string().max(20),
    senha: z.string().max(128),
  })
  .openapi("Cadastro");

export const EntradaDeLogin = z.object({ email: z.string().max(254), senha: z.string().max(128) }).openapi("Login");

export const EntradaDeEvento = z
  .object({
    titulo: z.string().max(120),
    descricao: z.string().max(5000),
    inicio: z.string().openapi({ example: "2027-05-10T09:00:00-03:00" }),
    local: z.string().max(200),
    capacidade: z.coerce.number().int(),
    imagemUrl: z.string().max(2000).nullish(),
    preco: z.string().max(12).nullish().openapi({ description: "Em reais (\"35,00\"). Vazio = gratuito." }),
    status: z.enum(["ativo", "encerrado", "cancelado"]),
  })
  .openapi("EntradaDeEvento");

export const EntradaDeContato = z
  .object({
    nome: z.string().max(120),
    email: z.string().max(254),
    telefone: z.string().max(20),
    assunto: z.string().max(120),
    mensagem: z.string().max(5000),
  })
  .openapi("MensagemDeContato");

export const paraEventoJson = (evento: Evento): z.infer<typeof EventoJson> => ({ ...evento, inicio: evento.inicio.toISOString() });

export const paraInscricaoJson = (inscricao: Inscricao & { id: number }): z.infer<typeof InscricaoJson> => ({
  id: inscricao.id,
  eventoId: inscricao.eventoId,
  status: inscricao.status,
  reservadaAte: inscricao.reservadaAte?.toISOString() ?? null,
  valorPagoCentavos: inscricao.valorPagoCentavos,
  criadaEm: inscricao.criadaEm.toISOString(),
});

export const paraParticipanteJson = (participante: Participante, { documentoCompleto = false } = {}): z.infer<typeof ParticipanteJson> => ({
  id: participante.id,
  nome: participante.nome,
  email: participante.email,
  tipoDocumento: participante.documento.tipo,
  documento: documentoCompleto ? participante.documento.numero : mascararDocumento(participante.documento),
  telefone: participante.telefone,
});
