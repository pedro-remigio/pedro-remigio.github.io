import { bindings, defineConfig } from "cf/config";

/**
 * Infraestrutura como código do Worker: bindings, domínio e observabilidade.
 * HYPERDRIVE_ID e DATABASE_URL vêm do ambiente (CI ou máquina local); segredos nunca entram aqui.
 */
export default defineConfig((contexto) => {
  const producao = contexto.mode === "production";
  return {
    worker: {
      name: "remigio-eventos",
      compatibilityDate: "2026-12-01",
      compatibilityFlags: ["nodejs_compat"],
      domains: producao ? ["eventos.pedroremigio.com.br"] : [],
      placement: { mode: "smart" },
      observability: { enabled: true, logs: { enabled: true, invocationLogs: true }, traces: { enabled: true } },
      env: {
        DB: bindings.hyperdrive({
          id: process.env.HYPERDRIVE_ID ?? "00000000000000000000000000000000",
          dev: { connectionString: process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/remigio_eventos" },
        }),
        LIMITE_AUTENTICACAO: bindings.rateLimit({ namespace: "1001", simple: { limit: 5, period: 60 } }),
        LIMITE_FORMULARIOS: bindings.rateLimit({ namespace: "1002", simple: { limit: 10, period: 60 } }),
        URL_DO_SITE: bindings.text(producao ? "https://eventos.pedroremigio.com.br" : (process.env.URL_DO_SITE ?? "http://localhost:4321")),
        EMAIL_REMETENTE: bindings.text("Remigio Eventos <nao-responda@pedroremigio.com.br>"),
        MP_API_URL: bindings.text(process.env.MP_API_URL ?? "https://api.mercadopago.com"),
        // Feature flags: troque para "desligado" no painel da Cloudflare para apagar a funcionalidade na hora.
        RECURSO_PAGAMENTOS: bindings.text("ligado"),
        RECURSO_EMAIL_DE_REDEFINICAO: bindings.text("ligado"),
        // Declarados só para o .dev.vars chegar ao Worker local e aos testes E2E. No deploy (SEGREDOS_NO_PAINEL=sim)
        // ficam de fora: declarados, o `cf deploy` recusa o primeiro deploy sem eles. São opcionais no código (sem eles,
        // pagamento e e-mail ficam desligados) e, cadastrados no painel, o deploy os mantém (keepSecrets).
        ...(process.env.SEGREDOS_NO_PAINEL === "sim"
          ? {}
          : { MP_ACCESS_TOKEN: bindings.secret(), MP_WEBHOOK_SECRET: bindings.secret(), RESEND_API_KEY: bindings.secret() }),
      },
    },
  };
});
