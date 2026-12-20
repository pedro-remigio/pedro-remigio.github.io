/// <reference types="astro/client" />
declare namespace App {
  interface Locals {
    /** Casos de uso desta requisição (abre a conexão com o banco só se forem usados). */
    casos: () => import("./core/aplicacao/casos-de-uso.ts").CasosDeUso;
    /** Conta da sessão atual, consultada uma vez por requisição. */
    conta: () => Promise<import("./core/aplicacao/portas.ts").Conta | null>;
  }
}
