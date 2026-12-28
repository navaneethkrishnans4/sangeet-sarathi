import { load } from 'cheerio';
import TurndownService from 'turndown';

const origin = 'https://sangeethmahal.com';

export function productURL(value: string) {
    const url = new URL(value);
    const path = url.pathname.match(/^\/(?:collections\/[\w-]+\/)?products\/([\w-]+)\/?$/);
    if (![origin, 'https://www.sangeethmahal.com'].includes(url.origin) || !path) throw Error();
    return origin + '/products/' + path[1];
}

export function photoURL(value: string) {
    const url = new URL(value, origin);
    if (url.origin !== origin || !/^\/cdn\/shop\/(files|products)\/[\w.-]+\.(jpe?g|png|webp)$/i.test(url.pathname)) throw Error();
    const photo = new URL(url.pathname, origin);
    const version = url.searchParams.get('v');
    if (version && /^\d+$/.test(version)) photo.searchParams.set('v',version);
    photo.searchParams.set('width','1600');
    return photo.href;
}

export function parseProduct(html: string) {
    const $ = load(html);
    const title = $('.product-details h1').first().text().trim();
    const images = new Set<string>();
    $('main media-gallery .product-media img').each((_, node) => {
        try { images.add(photoURL($(node).attr('src') || '')); } catch { /* Skip unsupported media. */ }
    });
    const body = $('.product-details rte-formatter').first();
    body.find('script,style,iframe,svg,img,form').remove();
    const md = new TurndownService({headingStyle:'atx',bulletListMarker:'-'});
    md.addRule('links',{filter:'a', replacement:text=>text});
    body.find('table').each((_,table)=>{
        const lines = $(table).find('tr').toArray().map(row =>
            $(row).find('td,th').toArray().map(cell => $(cell).text().trim().replace(/\s+/g,' ').replaceAll('|','/')).join(' — '));
        $(table).replaceWith($('<ul>').append(...lines.map(line=>$('<li>').text(line))));
    });
    const description = md.turndown(body.html() || '').slice(0,16000);
    if (!title || (!description && !images.size)) throw Error();
    return {title,description,images:[...images].slice(0,16)};
}
