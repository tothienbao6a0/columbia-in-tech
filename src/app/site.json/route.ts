import * as data from '@/data/site';
import { buildSiteJson } from '@/lib/agent';

export const dynamic = 'force-static';

export function GET() {
  return Response.json(buildSiteJson(data));
}
