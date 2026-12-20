# O que ficou de fora de propósito

Algumas práticas pedidas não se pagam num site deste tamanho. Ficam registradas aqui para que a ausência seja uma decisão, não um esquecimento.

## Opções consideradas

- **Kubernetes e orquestração de containers:** não há servidor para orquestrar; o Worker escala sozinho. Containers ficam no desenvolvimento e no CI (ADR 0010).
- **Eval-driven development:** não existe funcionalidade de IA cujas respostas precisem ser avaliadas. Se um dia houver (por exemplo, triagem das mensagens de contato), os evals entram junto com ela.
- **Orquestração de agentes em produção:** pela mesma razão. A parte de IA que faz sentido aqui é o desenvolvimento assistido: `AGENTS.md`, `CONTEXT.md` e estes ADRs dão contexto a qualquer agente que trabalhe no repositório.
- **OpenTelemetry para um coletor externo:** o Workers já guarda logs, traces e métricas; exportar para fora é só configuração quando houver um destino.
