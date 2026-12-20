import { criarDependenciasEmMemoria } from "../../../adaptadores/memoria/index.ts";
import { criarCasosDeUso } from "../casos-de-uso.ts";
import type { DadosDoEvento } from "../../dominio/evento.ts";

export const AGORA = new Date("2027-03-01T12:00:00Z");
export const DAQUI_A_UM_MES = new Date("2027-04-01T19:00:00Z");

/** Monta a aplicação inteira sobre adaptadores em memória, com relógio fixo. */
export function cenario() {
  const memoria = criarDependenciasEmMemoria({ agora: AGORA });
  const casos = criarCasosDeUso(memoria.deps);
  let sequencia = 0;

  const novoEvento = (dados: Partial<DadosDoEvento & { slug: string }> = {}) =>
    memoria.deps.eventos.criar({
      slug: `evento-${++sequencia}`,
      titulo: "Campeonato",
      descricao: "Descrição",
      inicio: DAQUI_A_UM_MES,
      local: "Maceió",
      capacidade: 10,
      imagemUrl: null,
      precoCentavos: null,
      status: "ativo",
      ...dados,
    });

  const novoParticipante = async () => {
    const numero = ++sequencia;
    const participante = await memoria.deps.participantes.criar({
      nome: `Participante ${numero}`,
      email: `p${numero}@exemplo.com`,
      documento: { tipo: "passaporte", numero: `AB${String(numero).padStart(6, "0")}` },
      telefone: "82999990000",
      senhaHash: "hash:senha-forte-123",
    });
    return { papel: "participante" as const, id: participante.id };
  };

  const admin = () => {
    memoria.adicionarAdministrador("admin@exemplo.com", "hash:senha-do-admin-123");
    return { papel: "admin" as const, id: 1 };
  };

  return { memoria, casos, novoEvento, novoParticipante, admin };
}
