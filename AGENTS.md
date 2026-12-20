# Instruções para agentes de IA

Contexto para qualquer agente (Claude Code, Codex, Copilot) que trabalhe neste repositório. Leia antes de mudar código.

## Leia primeiro

1. `CONTEXT.md`: o vocabulário do domínio. Use esses termos em nomes, testes e mensagens (Participante, Inscrição, Reserva, Vaga ocupada).
2. `docs/arquitetura.md`: camadas e regra de dependência.
3. `docs/adr/`: decisões que parecem estranhas sem contexto (bcrypt no Postgres, SQL sem ORM, Hyperdrive sem cache). Não "corrija" o que um ADR decidiu; proponha um ADR novo.

## Regras

- `src/core` não importa framework, `pg`, Hono, Astro nem `cloudflare:*`. O ESLint bloqueia. Precisa de algo de fora? Crie ou use uma porta em `src/core/aplicacao/portas.ts` e um adaptador em `src/adaptadores`.
- Toda porta nova ganha também o adaptador em memória (`src/adaptadores/memoria`), para os testes de casos de uso.
- Regra de negócio nova começa por um teste no caso de uso (TDD), usando `cenario()` de `src/core/aplicacao/testes/cenario.ts`.
- SQL sempre parametrizado (`$1`, `$2`). Nunca concatene entrada no SQL.
- Mudança de esquema: novo arquivo em `migrations/` com número seguinte; nunca edite migração já aplicada.
- Rota nova na API: declare com `createRoute` (contrato OpenAPI) em `src/adaptadores/http/api.ts`, depois rode `npm run openapi`.
- Texto do site em português do Brasil, sem travessão. Cores e fontes só pelos tokens de `src/estilos/tokens.css`.
- Dinheiro em centavos (inteiro). Datas exibidas no fuso `America/Maceio` (`src/lib/formato.ts`).
- Não registre em log senha, token, documento ou dados de cartão.

## Antes de entregar

```bash
npm run lint && npm run typecheck && npm test
npm run test:integration   # se mexeu em src/adaptadores/postgres ou migrations
npm run build:e2e && npm run test:e2e   # se mexeu em páginas ou fluxos
```

## Fluxo de trabalho

Branch curta a partir da `main`, pull request pequeno, CI verde, merge. Funcionalidade incompleta entra desligada por feature flag (ver `CONTRIBUTING.md`).
