import { telefone, textoObrigatorio } from "../compartilhado/texto.ts";
import { criarEmail } from "../dominio/email.ts";
import type { Dependencias, MensagemDeContato } from "./portas.ts";

export function casosDeContato(deps: Dependencias) {
  return {
    async enviar(dados: MensagemDeContato): Promise<void> {
      await deps.mensagensDeContato.registrar({
        nome: textoObrigatorio(dados.nome, "Nome", 120),
        email: criarEmail(dados.email),
        telefone: telefone(dados.telefone),
        assunto: textoObrigatorio(dados.assunto, "Assunto", 120),
        mensagem: textoObrigatorio(dados.mensagem, "Mensagem", 5000),
      });
      deps.registro.info("mensagem_de_contato_recebida");
    },
  };
}
