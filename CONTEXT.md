# Remigio Eventos

Plataforma onde a Remigio Eventos e Serviços publica eventos e onde participantes se inscrevem, pagam (quando o evento é pago) e emitem certificado de participação.

## Pessoas

**Participante**:
Pessoa com conta no site que se inscreve em eventos. Identificada por e-mail e por um documento.
_Evite_: usuário, cliente, inscrito (inscrito é quem tem uma Inscrição, não a conta)

**Administrador**:
Pessoa da organização que cadastra eventos e acompanha inscrições e mensagens. Não se inscreve em eventos.
_Evite_: admin (só no código e nas URLs), dono

**Documento**:
CPF, para brasileiros, ou número de passaporte, para estrangeiros. Um participante tem exatamente um, e ele não se repete entre contas.
_Evite_: CPF (quando puder ser passaporte), RG

**Sessão**:
Período em que uma conta (de participante ou de administrador) está autenticada no site, aberto ao entrar e encerrado ao sair ou ao expirar.
_Evite_: login (o ato é "entrar"), token

## Eventos

**Evento**:
Acontecimento com data, local e capacidade, ao qual participantes se inscrevem. Pode ser gratuito ou ter um preço.
_Evite_: show, palestra, atividade

**Status do evento**:
`ativo` (aceita inscrições), `encerrado` (já aconteceu; libera certificados) ou `cancelado` (não vai acontecer).

**Capacidade**:
Número máximo de vagas de um evento.
_Evite_: lotação, limite

**Vaga ocupada**:
Lugar contado contra a capacidade: toda inscrição confirmada e toda inscrição pendente cuja reserva ainda não venceu.

**Preço**:
Valor em reais que o participante paga para se inscrever. Evento sem preço é gratuito; não existe evento de preço zero.
_Evite_: valor, ingresso, taxa

## Inscrições e pagamentos

**Inscrição**:
Vínculo entre um participante e um evento. Cada participante tem no máximo uma por evento.
_Evite_: matrícula, registro, ticket

**Status da inscrição**:
`confirmada` (gratuita, ou paga e aprovada), `pendente` (aguardando pagamento) ou `cancelada`.

**Reserva**:
Prazo durante o qual uma inscrição pendente segura sua vaga enquanto o participante paga. Vencida a reserva, a vaga volta a ficar livre.
_Evite_: hold, bloqueio

**Pagamento**:
Transação feita no Mercado Pago para quitar o preço de uma inscrição. A inscrição só é confirmada quando o Mercado Pago informa um pagamento aprovado, no valor do preço.
_Evite_: cobrança, compra

**Notificação de pagamento**:
Aviso que o Mercado Pago envia quando um pagamento muda de situação. É só um gatilho: a situação real é sempre consultada no Mercado Pago.
_Evite_: webhook (é o mecanismo, não o conceito), callback

**Certificado**:
Comprovante de participação emitido para uma inscrição confirmada de um evento encerrado, identificado por um código de verificação.

## Contato

**Mensagem de contato**:
Texto enviado por qualquer visitante pelo formulário de contato, com nome, e-mail, telefone e assunto.
_Evite_: lead (termo de marketing), ticket
