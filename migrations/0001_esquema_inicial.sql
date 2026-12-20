-- Esquema da versão 2. Valores em dinheiro sempre em centavos (inteiros), datas sempre com fuso.
create extension if not exists pgcrypto;

create table participantes (
  id              integer generated always as identity primary key,
  nome            text not null,
  email           text not null unique check (email = lower(email)),
  tipo_documento  text not null check (tipo_documento in ('cpf', 'passaporte')),
  documento       text not null unique,
  telefone        text not null,
  senha_hash      text not null,
  criado_em       timestamptz not null default now()
);

create table administradores (
  id          integer generated always as identity primary key,
  email       text not null unique check (email = lower(email)),
  senha_hash  text not null,
  criado_em   timestamptz not null default now()
);

create table sessoes (
  token_hash  text primary key,
  papel       text not null check (papel in ('participante', 'admin')),
  conta_id    integer not null,
  expira_em   timestamptz not null,
  criada_em   timestamptz not null default now()
);
create index sessoes_conta on sessoes (papel, conta_id);
create index sessoes_expiracao on sessoes (expira_em);

create table tokens_de_redefinicao (
  token_hash      text primary key,
  participante_id integer not null references participantes (id) on delete cascade,
  expira_em       timestamptz not null,
  usado_em        timestamptz,
  criado_em       timestamptz not null default now()
);

create table eventos (
  id              integer generated always as identity primary key,
  slug            text not null unique,
  titulo          text not null,
  descricao       text not null,
  inicio          timestamptz not null,
  local           text not null,
  capacidade      integer not null check (capacidade > 0),
  imagem_url      text,
  preco_centavos  integer check (preco_centavos > 0),
  status          text not null default 'ativo' check (status in ('ativo', 'encerrado', 'cancelado')),
  criado_em       timestamptz not null default now()
);
create index eventos_status_inicio on eventos (status, inicio);

create table inscricoes (
  id                   integer generated always as identity primary key,
  participante_id      integer not null references participantes (id),
  evento_id            integer not null references eventos (id) on delete cascade,
  status               text not null check (status in ('confirmada', 'pendente', 'cancelada')),
  reservada_ate        timestamptz,
  pagamento_id         text,
  valor_pago_centavos  integer,
  criada_em            timestamptz not null default now(),
  atualizada_em        timestamptz not null default now(),
  unique (participante_id, evento_id)
);
create index inscricoes_evento_status on inscricoes (evento_id, status);

create table mensagens_de_contato (
  id         integer generated always as identity primary key,
  nome       text not null,
  email      text not null,
  telefone   text not null,
  assunto    text not null,
  mensagem   text not null,
  criada_em  timestamptz not null default now()
);
