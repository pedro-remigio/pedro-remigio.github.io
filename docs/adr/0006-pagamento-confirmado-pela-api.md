# A situação do pagamento vem sempre da API do Mercado Pago

A notificação (webhook) e a URL de retorno são tratadas como simples avisos. A notificação precisa ter assinatura válida (`x-signature`, HMAC-SHA256) e, mesmo assim, o caso de uso consulta o pagamento na API com o nosso token, confere valor, moeda e inscrição e só então confirma. A página de retorno mostra o que está no banco, nunca o `status` da URL.

## Consequências

- Uma notificação forjada ou repetida não confirma nem duplica nada: aplicar o mesmo pagamento duas vezes dá o mesmo resultado.
- Se o Mercado Pago estiver fora, o webhook responde 5xx e ele reenvia depois.
- Boleto fica desabilitado: leva dias para compensar e a reserva da vaga dura 30 minutos.
