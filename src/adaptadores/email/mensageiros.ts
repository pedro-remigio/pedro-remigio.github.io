import type { Mensageiro, Registro } from "../../core/aplicacao/portas.ts";

/** E-mail transacional via Resend (plano gratuito). O remetente precisa ser de um domínio verificado lá. */
export function mensageiroResend({ apiKey, remetente, fetch = globalThis.fetch }: { apiKey: string; remetente: string; fetch?: typeof globalThis.fetch }): Mensageiro {
  return {
    async enviar({ para, assunto, texto }) {
      const resposta = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: remetente, to: [para], subject: assunto, text: texto }),
      });
      if (!resposta.ok) throw new Error(`Resend respondeu ${resposta.status}`);
    },
  };
}

/** Desenvolvimento local: o e-mail vai para o log em vez de sair. */
export function mensageiroNoLog(registro: Registro): Mensageiro {
  return {
    async enviar({ para, assunto, texto }) {
      registro.info("email_nao_enviado_em_desenvolvimento", { para, assunto, texto });
    },
  };
}
