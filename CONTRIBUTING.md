# Como contribuir

## Trunk-based development

- A `main` está sempre publicável: cada merge vai para produção pelo workflow de deploy.
- Trabalhe em branches curtas (horas ou poucos dias), com pull requests pequenos.
- O merge exige CI verde: lint, tipos, testes unitários, de contrato, de integração, E2E, Lighthouse e verificações de segurança.
- Funcionalidade que ainda não está pronta para o público entra **desligada** por feature flag (`RECURSO_*` em `cloudflare.config.ts` e na porta `Recursos`), em vez de esperar numa branch longa.

## Commits

Mensagens curtas no imperativo, com prefixo: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`, `ci:`.

## Antes do pull request

```bash
npm run lint && npm run typecheck && npm test && npm run test:integration
```

Mudou uma decisão de arquitetura? Escreva um ADR em `docs/adr/`. Criou um termo novo de domínio? Acrescente em `CONTEXT.md`.
