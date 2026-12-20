// Uso: DATABASE_URL=... ADMIN_EMAIL=... ADMIN_SENHA=... npm run db:seed [-- --demo]
// Sem --demo: o administrador e as edições reais da Remigio Eventos (seguro em produção, idempotente).
// Com --demo: também eventos futuros fictícios, só para desenvolvimento e testes E2E.
import pg from "pg";
import { bancoComPool } from "../src/adaptadores/postgres/banco.ts";
import { eventosNoPostgres, senhasNoPostgres } from "../src/adaptadores/postgres/repositorios.ts";
import type { DadosDoEvento } from "../src/core/dominio/evento.ts";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Defina DATABASE_URL.");
const pool = new pg.Pool({ connectionString: url, max: 2 });
const banco = bancoComPool(pool);
const eventos = eventosNoPostgres(banco);
const DIA = 24 * 60 * 60 * 1000;

const unsplash = (id: string) => `https://images.unsplash.com/photo-${id}?q=80&w=1280&auto=format&fit=crop`;
const edicoes: (DadosDoEvento & { slug: string })[] = [
  { slug: "supercon-maceio", titulo: "SuperCon Maceió", descricao: "O maior festival de cultura pop de Alagoas: anime, cosplay, games e muito mais reunidos em um só lugar. Três dias de programação com atrações nacionais e internacionais.", inicio: new Date("2023-06-23T09:00:00-03:00"), local: "Centro de Convenções de Maceió", capacidade: 5000, imagemUrl: unsplash("1540575467063-178a50c2df87"), precoCentavos: null, status: "encerrado" },
  { slug: "game-experience", titulo: "Game Experience", descricao: "O evento de games mais aguardado do Nordeste. Torneios, lançamentos, área de realidade virtual e encontro com streamers.", inicio: new Date("2025-04-24T10:00:00-03:00"), local: "Centro de Convenções de Maceió", capacidade: 3000, imagemUrl: unsplash("1511512578047-dfb367046420"), precoCentavos: null, status: "encerrado" },
  { slug: "campeonato-de-league-of-legends-maceio", titulo: "Campeonato de League of Legends Maceió", descricao: "O maior torneio de League of Legends de Maceió. Dispute com os melhores jogadores da cidade em partidas emocionantes, com prêmios para as equipes.", inicio: new Date("2026-08-08T19:00:00-03:00"), local: "Blackout Lan House, R. Delegado Nataniel Ferreira da Silva, 102, Poço, Maceió/AL", capacidade: 64, imagemUrl: unsplash("1542751371-adc38448a05e"), precoCentavos: 3500, status: "encerrado" },
  { slug: "tech-summit-nordeste-2026", titulo: "Tech Summit Nordeste 2026", descricao: "Conferência de tecnologia e inovação com palestras sobre IA, cloud, desenvolvimento web e empreendedorismo digital. Networking e workshops práticos.", inicio: new Date("2026-09-15T08:00:00-03:00"), local: "Hotel Radisson Maceió", capacidade: 800, imagemUrl: unsplash("1515187029135-18ee286d815b"), precoCentavos: null, status: "encerrado" },
  { slug: "oxetech-festival-2026", titulo: "Oxetech Festival 2026", descricao: "Festival de tecnologia, cultura maker e empreendedorismo com startups, desenvolvedores e entusiastas de inovação. Hackathon e feira de projetos.", inicio: new Date("2026-11-08T09:00:00-03:00"), local: "Parque do Centenário, Maceió", capacidade: 2000, imagemUrl: unsplash("1522071820081-009f0129c71c"), precoCentavos: null, status: "encerrado" },
];

const daquiA = (dias: number, hora: number) => {
  const data = new Date(Date.now() + dias * DIA);
  data.setUTCHours(hora + 3, 0, 0, 0);
  return data;
};
const demonstracao: (DadosDoEvento & { slug: string })[] = [
  { slug: "demo-torneio-de-smash", titulo: "Torneio de Smash (demonstração)", descricao: "Evento fictício para desenvolvimento local.", inicio: daquiA(30, 14), local: "Maceió", capacidade: 32, imagemUrl: unsplash("1542751371-adc38448a05e"), precoCentavos: 2000, status: "ativo" },
  { slug: "demo-meetup-de-tecnologia", titulo: "Meetup de tecnologia (demonstração)", descricao: "Evento fictício para desenvolvimento local.", inicio: daquiA(45, 19), local: "Maceió", capacidade: 80, imagemUrl: unsplash("1515187029135-18ee286d815b"), precoCentavos: null, status: "ativo" },
];

try {
  const { ADMIN_EMAIL: email, ADMIN_SENHA: senha } = process.env;
  if (email && senha) {
    if (senha.length < 12) throw new Error("ADMIN_SENHA precisa de pelo menos 12 caracteres.");
    const hash = await senhasNoPostgres(banco).gerarHash(senha);
    await banco.consultar("insert into administradores (email, senha_hash) values ($1, $2) on conflict (email) do update set senha_hash = excluded.senha_hash", [email.trim().toLowerCase(), hash]);
    console.log(`Administrador pronto: ${email}`);
  }
  for (const evento of [...edicoes, ...(process.argv.includes("--demo") ? demonstracao : [])]) {
    if (await eventos.buscarPorSlug(evento.slug)) continue;
    await eventos.criar(evento);
    console.log(`Evento criado: ${evento.titulo}`);
  }
} finally {
  await pool.end();
}
