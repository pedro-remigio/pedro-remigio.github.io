import { invalido } from "../compartilhado/erros.ts";
import { precoEmCentavos } from "./dinheiro.ts";
import { textoObrigatorio } from "../compartilhado/texto.ts";

export type StatusEvento = "ativo" | "encerrado" | "cancelado";
export const STATUS_EVENTO: readonly StatusEvento[] = ["ativo", "encerrado", "cancelado"];

export type Evento = {
  readonly id: number;
  readonly slug: string;
  readonly titulo: string;
  readonly descricao: string;
  readonly inicio: Date;
  readonly local: string;
  readonly capacidade: number;
  readonly imagemUrl: string | null;
  readonly precoCentavos: number | null;
  readonly status: StatusEvento;
};

export type DadosDoEvento = Omit<Evento, "id" | "slug">;

/** Campos como chegam do formulário do administrador (texto), antes de virar um Evento válido. */
export type EntradaDoEvento = {
  titulo: string;
  descricao: string;
  inicio: string;
  local: string;
  capacidade: number;
  imagemUrl?: string | null;
  preco?: string | null;
  status: StatusEvento;
};

export const eventoEhPago = (evento: Evento): boolean => evento.precoCentavos !== null;
export const eventoJaComecou = (evento: Evento, agora: Date): boolean => evento.inicio.getTime() <= agora.getTime();

export function validarEvento(entrada: EntradaDoEvento): DadosDoEvento {
  const titulo = textoObrigatorio(entrada.titulo, "Título", 120);
  const inicio = new Date(entrada.inicio);
  if (Number.isNaN(inicio.getTime())) throw invalido("Data do evento inválida.");
  if (!Number.isInteger(entrada.capacidade) || entrada.capacidade < 1) throw invalido("A capacidade deve ser um número inteiro maior que zero.");
  if (!STATUS_EVENTO.includes(entrada.status)) throw invalido("Status do evento inválido.");
  return {
    titulo,
    descricao: textoObrigatorio(entrada.descricao, "Descrição", 5000),
    local: textoObrigatorio(entrada.local, "Local", 200),
    inicio,
    capacidade: entrada.capacidade,
    imagemUrl: urlDeImagem(entrada.imagemUrl),
    precoCentavos: precoEmCentavos(entrada.preco ?? ""),
    status: entrada.status,
  };
}

export function gerarSlug(titulo: string): string {
  return titulo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function urlDeImagem(valor: string | null | undefined): string | null {
  const texto = valor?.trim() ?? "";
  if (texto === "") return null;
  if (!URL.canParse(texto) || new URL(texto).protocol !== "https:") throw invalido("A imagem deve ser um endereço https.");
  return texto;
}
