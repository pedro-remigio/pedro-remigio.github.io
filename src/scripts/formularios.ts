/**
 * Formulários que falam com a API em JSON. Um único comportamento para o site todo:
 * <form data-api="/api/..." data-metodo="POST" data-sucesso="/destino" data-mensagem="Texto de sucesso">.
 * Erros vêm em Problem Details e aparecem no .aviso do próprio formulário.
 */
import { destinoSeguro } from "../lib/destino.ts";

type Problema = { detail?: string; status?: number };


function lerCampos(formulario: HTMLFormElement): Record<string, unknown> {
  const dados: Record<string, unknown> = Object.fromEntries(new FormData(formulario));
  for (const campo of formulario.querySelectorAll<HTMLInputElement>("[data-numero]")) dados[campo.name] = Number(campo.value);
  for (const campo of formulario.querySelectorAll<HTMLInputElement>("[data-fuso]")) dados[campo.name] = `${campo.value}:00${campo.dataset.fuso}`;
  for (const campo of formulario.querySelectorAll<HTMLInputElement>("[data-da-url]")) dados[campo.name] = new URLSearchParams(location.search).get(campo.name) ?? "";
  return dados;
}

function mostrar(aviso: HTMLElement | null, texto: string, tipo: "erro" | "ok") {
  if (!aviso) return;
  aviso.textContent = texto;
  aviso.className = `aviso aviso--${tipo}`;
}

async function enviar(formulario: HTMLFormElement) {
  const { api, metodo = "POST", sucesso, mensagem, confirmar } = formulario.dataset;
  if (!api || (confirmar && !window.confirm(confirmar))) return;
  const aviso = formulario.querySelector<HTMLElement>(".aviso");
  const botao = formulario.querySelector<HTMLButtonElement>("button[type=submit]");
  botao?.setAttribute("disabled", "");
  botao?.setAttribute("aria-busy", "true");
  try {
    const temCorpo = metodo !== "DELETE";
    const resposta = await fetch(api, {
      method: metodo,
      headers: temCorpo ? { "content-type": "application/json" } : {},
      body: temCorpo ? JSON.stringify(lerCampos(formulario)) : undefined,
    });
    if (resposta.status === 401 && formulario.hasAttribute("data-exige-sessao")) {
      location.assign(`/entrar?volta=${encodeURIComponent(location.pathname)}`);
      return;
    }
    const corpo = (resposta.headers.get("content-type")?.includes("json") ? await resposta.json() : null) as (Problema & { checkoutUrl?: string | null }) | null;
    if (!resposta.ok) {
      mostrar(aviso, corpo?.detail ?? "Não deu certo. Tente de novo.", "erro");
      return;
    }
    if (corpo?.checkoutUrl) return location.assign(corpo.checkoutUrl);
    const destino = destinoSeguro(new URLSearchParams(location.search).get("volta"), location.origin) ?? sucesso;
    if (destino) return location.assign(destino);
    mostrar(aviso, mensagem ?? "Pronto.", "ok");
    formulario.reset();
  } catch {
    mostrar(aviso, "Sem conexão com o servidor. Confira sua internet e tente de novo.", "erro");
  } finally {
    botao?.removeAttribute("disabled");
    botao?.removeAttribute("aria-busy");
  }
}

for (const formulario of document.querySelectorAll<HTMLFormElement>("form[data-api]")) {
  formulario.addEventListener("submit", (evento) => {
    evento.preventDefault();
    void enviar(formulario);
  });
}
