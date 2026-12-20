import { naoAutenticado, proibido } from "../compartilhado/erros.ts";
import type { Conta } from "./portas.ts";

export function exigirParticipante(conta: Conta | null): number {
  if (!conta) throw naoAutenticado();
  if (conta.papel !== "participante") throw proibido("Esta ação é só para participantes.");
  return conta.id;
}

export function exigirAdministrador(conta: Conta | null): number {
  if (!conta) throw naoAutenticado();
  if (conta.papel !== "admin") throw proibido("Acesso restrito à organização.");
  return conta.id;
}
