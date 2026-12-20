# Cloudflare Workers + Neon Postgres, saindo da AWS

A versão 1 rodava numa EC2 com Docker e um certificado HTTPS instalado à mão, que venceu e derrubou a API. Escolhemos Workers (site e API num só deploy, sem servidor para manter, certificado automático, plano gratuito sem hibernação) com Postgres no Neon (gratuito, sem prazo de validade, região São Paulo) ligado pelo Hyperdrive, que mantém o pool de conexões perto do Worker.

## Opções consideradas

- **Render + Neon:** mantinha o Express, mas o serviço gratuito dorme após 15 minutos e leva cerca de 1 minuto para acordar.
- **Cloudflare D1:** tudo num lugar só, mas troca Postgres por SQLite e foge do stack do restante do portfólio.

## Consequências

- Limites do plano gratuito: 100 mil requisições por dia no Worker e no Hyperdrive, 10 ms de CPU por requisição (ver ADR 0003), 1 GB no Neon.
- O cache de consultas do Hyperdrive precisa ficar **desligado**: sessão, vagas e pagamentos não podem ser lidos de cache.
