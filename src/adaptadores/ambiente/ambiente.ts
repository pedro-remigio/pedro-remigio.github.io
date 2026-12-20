import type { NomeDoRecurso, Recursos, Registro } from "../../core/aplicacao/portas.ts";

/** Variáveis e segredos que o app lê do ambiente (Cloudflare, .dev.vars ou process.env). */
export type Ambiente = {
  URL_DO_SITE?: string;
  MP_ACCESS_TOKEN?: string;
  MP_WEBHOOK_SECRET?: string;
  MP_API_URL?: string;
  RESEND_API_KEY?: string;
  EMAIL_REMETENTE?: string;
  RECURSO_PAGAMENTOS?: string;
  RECURSO_EMAIL_DE_REDEFINICAO?: string;
};

/**
 * Feature flags lidas do ambiente: "desligado" apaga a funcionalidade sem novo deploy de código.
 * Uma funcionalidade sem a credencial que ela usa fica desligada sozinha.
 */
export function recursosDoAmbiente(ambiente: Ambiente): Recursos {
  const ligados: Record<NomeDoRecurso, boolean> = {
    pagamentos: ambiente.RECURSO_PAGAMENTOS !== "desligado" && Boolean(ambiente.MP_ACCESS_TOKEN),
    email_de_redefinicao: ambiente.RECURSO_EMAIL_DE_REDEFINICAO !== "desligado" && Boolean(ambiente.RESEND_API_KEY),
  };
  return { ativo: (nome) => ligados[nome] };
}

/** Logs estruturados em JSON: o Workers Logs indexa cada campo (filtrar por evento, requisição, nível). */
export function registroEmJson(contexto: Record<string, unknown> = {}): Registro {
  const escrever = (nivel: "info" | "warn" | "error") => (evento: string, dados: Record<string, unknown> = {}) =>
    console[nivel === "info" ? "log" : nivel](JSON.stringify({ nivel, evento, ...contexto, ...dados }));
  return { info: escrever("info"), aviso: escrever("warn"), erro: escrever("error") };
}
