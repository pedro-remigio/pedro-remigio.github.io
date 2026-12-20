# SQL escrito à mão em vez de Prisma

A versão 1 usava Prisma. No Workers o cliente do Prisma aumenta o bundle e gasta CPU por consulta, e o orçamento é de 10 ms. Os repositórios usam `pg` com SQL parametrizado (sem concatenação: OWASP A05), migrações em `migrations/*.sql` e um executor de migrações de 20 linhas com teste.

## Consequências

- A regra de "vaga ocupada" existe em dois lugares: no domínio (`ocupaVaga`) e numa expressão SQL (`OCUPA_VAGA`) para contar sem trazer linhas. O teste de integração da reserva vencida garante que os dois concordam.
