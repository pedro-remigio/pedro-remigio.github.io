import { formatarReais } from "../core/dominio/dinheiro.ts";

const FUSO = "America/Maceio";
const dia = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "numeric" });
const mes = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, month: "short" });
const longa = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, weekday: "long", day: "numeric", month: "long", year: "numeric" });
const hora = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "numeric", minute: "2-digit" });
const ano = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, year: "numeric" });
const curtaComAno = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric" });
const paraCampo = new Intl.DateTimeFormat("sv-SE", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

/** "15 mai", para o cartaz e as linhas. */
export const dataDoCartaz = (data: Date) => `${dia.format(data)} ${mes.format(data).replace(".", "")}`;
export const dataPorExtenso = (data: Date) => longa.format(data);
export const horario = (data: Date) => hora.format(data).replace(":00", "h").replace(":", "h");
export const anoDe = (data: Date) => ano.format(data);
export const dataCurta = (data: Date) => curtaComAno.format(data);
export const preco = (centavos: number | null) => (centavos === null ? "Gratuito" : formatarReais(centavos));
/** Valor para <input type="datetime-local">, no fuso de Maceió. */
export const valorDeCampoDeData = (data: Date) => paraCampo.format(data).replace(" ", "T");
/** O fuso de Maceió não tem horário de verão: o formulário do admin envia o horário local com -03:00. */
export const FUSO_DO_FORMULARIO = "-03:00";

/** Fotos do Unsplash aceitam largura na URL: gera srcset; outras URLs ficam como estão. */
export function imagemResponsiva(url: string, larguras = [640, 960, 1280]) {
  if (!url.startsWith("https://images.unsplash.com/")) return { src: url, srcset: undefined };
  const comLargura = (largura: number) => {
    const endereco = new URL(url);
    endereco.searchParams.set("w", String(largura));
    endereco.searchParams.set("auto", "format");
    endereco.searchParams.set("fit", "crop");
    return endereco.toString();
  };
  return { src: comLargura(larguras.at(-1)!), srcset: larguras.map((largura) => `${comLargura(largura)} ${largura}w`).join(", ") };
}

export const STATUS_DA_INSCRICAO = { confirmada: "Confirmada", pendente: "Aguardando pagamento", cancelada: "Cancelada" } as const;
