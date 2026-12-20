import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";

/** Em HTTPS o prefixo __Host- obriga Secure, Path=/ e nenhum Domain: o cookie não vaza para subdomínios. */
export const nomeDoCookie = (https: boolean) => (https ? "__Host-sessao" : "sessao");

export function lerTokenDaSessao(c: Context, https: boolean): string | undefined {
  return getCookie(c, nomeDoCookie(https));
}

export function gravarSessao(c: Context, https: boolean, { token, expiraEm }: { token: string; expiraEm: Date }): void {
  setCookie(c, nomeDoCookie(https), token, { httpOnly: true, secure: https, sameSite: "Lax", path: "/", expires: expiraEm });
}

export function apagarSessao(c: Context, https: boolean): void {
  deleteCookie(c, nomeDoCookie(https), { path: "/", secure: https });
}
