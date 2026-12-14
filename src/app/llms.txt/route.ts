import * as data from '@/data/site';
import { renderLlmsTxt } from '@/lib/agent';

export const dynamic = 'force-static';

export function GET() {
  return new Response(renderLlmsTxt(data), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
