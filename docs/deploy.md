# Colocar no ar (uma vez só)

Depois destes passos, todo merge na `main` publica sozinho: o CI testa, o deploy aplica as migrações no Neon e sobe o Worker. Tudo usa planos gratuitos.

## 1. Banco no Neon

1. Entre em [neon.com](https://neon.com) com a conta do GitHub e crie o projeto `remigio-eventos`, região **AWS São Paulo (sa-east-1)**.
2. Em **Connect**, desligue **Connection pooling** e copie a connection string **direta** (sem `-pooler` no host). Apague do fim o trecho `&channel_binding=require` e mantenha `?sslmode=require`. Ela é o `DATABASE_URL` dos passos 2 e 5.

## 2. Hyperdrive na Cloudflare

1. No painel da Cloudflare: **Storage & databases > Hyperdrive > Create configuration**, nome `remigio-eventos`, colando a connection string do Neon.
2. **Desligue o cache** (caching disabled): sessão, vagas e pagamentos não podem vir de cache (ADR 0002).
3. Anote o **ID** da configuração: é o `HYPERDRIVE_ID`.

## 3. Token da Cloudflare para o deploy

Em **My Profile > API Tokens > Create Token**, use o modelo **Edit Cloudflare Workers** e acrescente **Zone > DNS > Edit** e **Zone > Zone > Read** para a zona `pedroremigio.com.br` (o domínio próprio cria o registro DNS sozinho). Anote também o **Account ID** (aparece na página inicial da conta).

## 4. DNS

Apague o registro `CNAME eventos → pedro-remigio.github.io`: o Worker cria o dele no primeiro deploy. Depois desative o GitHub Pages deste repositório (**Settings > Pages > Unpublish**).

## 5. Segredos no GitHub

Em **Settings > Environments**, crie o ambiente `producao` e cadastre:

| Tipo | Nome | Valor |
| --- | --- | --- |
| Secret | `DATABASE_URL` | connection string do Neon |
| Secret | `CLOUDFLARE_API_TOKEN` | token do passo 3 |
| Secret | `ADMIN_EMAIL` | e-mail do administrador |
| Secret | `ADMIN_SENHA` | senha nova, com 12 caracteres ou mais |
| Variable | `CLOUDFLARE_ACCOUNT_ID` | Account ID |
| Variable | `HYPERDRIVE_ID` | ID do passo 2 |

Em **Settings > Advanced Security**, ligue o **Dependency graph** (o passo de revisão de dependências do CI precisa dele). Em **Settings > Branches**, proteja a `main` exigindo o CI verde antes do merge.

## 6. Segredos do Worker (Mercado Pago e e-mail)

No painel da Cloudflare, **Workers & Pages > remigio-eventos > Settings > Variables and Secrets**, cadastre como **Secret**:

- `MP_ACCESS_TOKEN`: Access Token de **produção** da aplicação "Remigio Eventos" no [painel do Mercado Pago](https://www.mercadopago.com.br/developers/panel/app) (Credenciais de produção).
- `MP_WEBHOOK_SECRET`: a assinatura secreta do passo 7.
- `RESEND_API_KEY` (opcional): sem ela, a recuperação de senha por e-mail fica desligada e o site manda a pessoa para o contato.

## 7. Webhook do Mercado Pago

Na aplicação "Remigio Eventos", em **Webhooks > Configurar notificações**, modo **produção**:

- URL: `https://eventos.pedroremigio.com.br/api/pagamentos/notificacoes`
- Evento: **Pagamentos**

Salve e copie a **assinatura secreta** gerada para o `MP_WEBHOOK_SECRET`. Sem esse segredo o webhook responde 503 e nenhuma inscrição paga é confirmada.

## 8. E-mail (opcional, Resend)

Crie uma conta no [Resend](https://resend.com), adicione o domínio `pedroremigio.com.br`, copie os registros DNS que ele mostrar para a Cloudflare e gere uma API key. O remetente é `nao-responda@pedroremigio.com.br`.

## 9. Publicar

Faça o merge do pull request. Acompanhe em **Actions**: CI, depois Deploy. O passo final confere `https://eventos.pedroremigio.com.br/api/saude`.

## Botões de emergência

Em **Variables and Secrets** do Worker, troque `RECURSO_PAGAMENTOS` para `desligado`: eventos pagos param de aceitar inscrição na hora, sem deploy. O mesmo vale para `RECURSO_EMAIL_DE_REDEFINICAO`.
