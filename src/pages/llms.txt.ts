import type { APIRoute } from 'astro';
import * as data from '../data/site';
import { renderLlmsTxt } from '../lib/agent';

export const GET: APIRoute = () =>
  new Response(renderLlmsTxt(data), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
