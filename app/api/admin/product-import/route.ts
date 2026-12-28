import { requireRole } from '@/lib/access';
import { parseProduct, productURL, photoURL } from '@/lib/mahal';

export async function POST(req: Request) {
  const denied = await requireRole("admin", true);
  if (denied) return denied;
    let url: string, image: boolean;
    try {
        const body = await req.json();
        image = body.image === true;
        if (typeof body.url !== 'string' || body.url.length > 2048) throw Error();
        url = image ? photoURL(body.url) : productURL(body.url);
    } catch {
        return Response.json({error:'Enter a Sangeeth Mahal product link.'},{status:400});
    }
    try {
        const source = await fetch(url, {redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
        if (source.status === 429) {
            return Response.json({error:'Sangeeth Mahal is limiting requests. Please try again later.'},{status:429});
        }
        const type = source.headers.get('content-type')?.split(';')[0];
        if (!source.ok || !source.body || !type ||
            !(image ? ['image/jpeg','image/webp','image/png'].includes(type) : type === 'text/html')) throw Error();
        const reader = source.body.getReader();
        const chunks = [];
        let size = 0;
        while (true) {
            const {done,value} = await reader.read();
            if (done) break;
            size += value.length;
            if (size > (image ? 6000000 : 2500000)) { await reader.cancel(); throw Error(); }
            chunks.push(value);
        }
        const bytes = Buffer.concat(chunks);
        if (image) return new Response(bytes,{headers:{'Content-Type':type,'Cache-Control':'private, no-store'}});
        return Response.json(parseProduct(bytes.toString('utf8')));
    } catch {
        return Response.json({error:'Could not read this listing or photo. Check the link and try again.'},{status:502});
    }
}
