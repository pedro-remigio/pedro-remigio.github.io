# Arquitetura

O sistema é um único Worker na Cloudflare que serve o site (Astro) e a API (Hono), com Postgres no Neon. O código segue a arquitetura hexagonal: um núcleo de domínio e casos de uso que não conhece framework nenhum, cercado de adaptadores.

```mermaid
flowchart LR
  subgraph Navegador
    P[Participante]
    A[Administrador]
  end
  subgraph Cloudflare["Cloudflare (Worker remigio-eventos)"]
    E[Arquivos estáticos<br/>páginas, CSS, fontes]
    subgraph Adaptadores de entrada
      H[API HTTP Hono<br/>contrato OpenAPI]
      S[Páginas SSR Astro]
    end
    subgraph Núcleo
      C[Casos de uso]
      D[Domínio<br/>Evento, Inscrição, Documento, Dinheiro]
    end
    subgraph Adaptadores de saída
      R[Repositórios Postgres]
      G[Gateway Mercado Pago]
      M[E-mail Resend]
      L[Rate limit Cloudflare]
    end
    HD[Hyperdrive]
  end
  N[(Neon Postgres<br/>São Paulo)]
  MP[Mercado Pago]
  RS[Resend]

  P --> E & H & S
  A --> S & H
  H & S --> C --> D
  C --> R & G & M
  H --> L
  R --> HD --> N
  G --> MP
  MP -- notificação assinada --> H
  M --> RS
```

## Camadas e a regra de dependência

| Pasta | O que é | Pode importar |
| --- | --- | --- |
| `src/core/dominio` | Regras puras: vaga ocupada, reserva de 30 minutos, CPF, preço em centavos, quando sai certificado | nada de fora |
| `src/core/aplicacao` | Casos de uso e as portas (interfaces) de que eles precisam | domínio |
| `src/adaptadores` | Postgres, Mercado Pago, Resend, HTTP, cripto, ambiente e as versões em memória | núcleo e bibliotecas |
| `src/composicao` | Raiz de composição: liga cada porta ao adaptador real | tudo |
| `src/pages`, `src/components`, `src/layouts` | Interface (Astro) | casos de uso via `Astro.locals` |

A regra "o núcleo não importa framework nem adaptador" é verificada pelo ESLint (ADR 0001). O vocabulário do domínio está em [`CONTEXT.md`](../CONTEXT.md).

## SOLID e Object Calisthenics, na prática

- **Responsabilidade única:** cada caso de uso faz uma coisa (`inscrever`, `processarNotificacao`, `redefinirSenha`); a borda HTTP só traduz.
- **Aberto/fechado e inversão de dependência:** o núcleo depende de portas; adaptadores novos (outro gateway, outro hash de senha) entram sem tocar nele.
- **Segregação de interfaces:** portas pequenas (`Senhas`, `Tokens`, `Relogio`, `Recursos`) em vez de um "serviço" genérico.
- **Primitivos embrulhados:** `Documento`, e-mail normalizado e dinheiro em centavos são objetos de valor validados na criação.
- **Sem `else` e um nível de indentação:** as regras usam retorno antecipado (`abrirInscricao`, `aplicarPagamento`).
- **Não seguido ao pé da letra:** "no máximo duas variáveis de instância" e "sem getters". As entidades são registros imutáveis com funções puras, que em TypeScript são mais simples de testar do que classes.

## Fluxo de uma inscrição paga

1. `POST /api/inscricoes` → `inscrever` trava a linha do evento (`select ... for update`), conta as vagas ocupadas e grava a inscrição **pendente** com reserva de 30 minutos.
2. O caso de uso cria a preferência no Mercado Pago (vence junto com a reserva) e devolve a URL do checkout.
3. O Mercado Pago chama `POST /api/pagamentos/notificacoes`. A assinatura é conferida, o pagamento é **consultado na API** e só então a inscrição vira **confirmada** (ADR 0006).
4. A página `/pagamento/retorno` mostra a situação que está no banco.

## Observabilidade

- **Logs:** JSON estruturado (`registroEmJson`) com `requisicaoId` (o `cf-ray`), rota, status e duração de cada requisição, mais eventos de negócio (`inscricao_aberta`, `pagamento_aplicado`, `pagamento_divergente`, `login_recusado`). O Workers Logs indexa cada campo.
- **Tracing:** traces automáticos do Workers ligados em `cloudflare.config.ts`.
- **Métricas:** requisições, erros, CPU e latência no painel do Workers; consultas no painel do Neon.
- **Saúde:** `GET /api/saude`, conferido pelo deploy depois de cada publicação.

## Pirâmide de testes

| Nível | Onde | Quantos | Roda em |
| --- | --- | --- | --- |
| Objetos de valor, formatos e redirecionamento | `src/core/dominio`, `src/lib` | 23 | milissegundos |
| Casos de uso (adaptadores em memória) | `src/core/aplicacao/*.test.ts` | 40 | milissegundos |
| Adaptadores (Mercado Pago, segurança) | `src/adaptadores/**/*.test.ts`, `src/seguranca.test.ts` | 12 | milissegundos |
| Contrato HTTP e defesas da borda | `tests/http` | 12 | milissegundos |
| Integração com Postgres real | `tests/integracao` | 7 | segundos |
| E2E no navegador, desktop e celular | `tests/e2e` | 8 | segundos |
| Lighthouse | `lighthouserc.json` | 5 páginas | CI |
