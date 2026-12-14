import type { APIRoute } from 'astro';
import * as data from '../data/site';
import { buildSiteJson } from '../lib/agent';

export const GET: APIRoute = () => Response.json(buildSiteJson(data));
