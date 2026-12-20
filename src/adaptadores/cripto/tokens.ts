import type { Tokens } from "../../core/aplicacao/portas.ts";

/** Tokens de sessão e de redefinição: 256 bits aleatórios; no banco fica só o SHA-256 (vazamento do banco não abre sessões). */
export const tokensWebCrypto: Tokens = {
  gerar() {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  async resumir(token) {
    const resumo = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    return [...new Uint8Array(resumo)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  },
};
