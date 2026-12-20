import type { APIRoute } from "astro";
import { api } from "../../composicao/cloudflare.ts";

export const prerender = false;

/** Toda a API (/api/*) é o app Hono; o Astro só entrega a requisição a ele. */
export const ALL: APIRoute = ({ request }) => api.fetch(request);
