'use client';
import {useRef,useState} from 'react';
import Image from 'next/image';
import ProductDescription from './ProductDescription';
import styles from './ProductDescription.module.css';

type Listing = { title:string; description:string; images:string[] };
async function request(url:string,image=false) {
    const response = await fetch('/api/admin/product-import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url,image})});
    if (!response.ok) throw Error((await response.json()).error);
    return response;
}

export default function DescriptionEditor({text,change,upload,busy,productId}:{
    text:string;change:(s:string)=>void;upload:(files:File[])=>Promise<void>;busy:boolean;productId:string
}) {
    const field = useRef<HTMLTextAreaElement>(null);
    const [link,setLink]=useState('');
    const [source,setSource]=useState<Listing>();
    const [status,setStatus]=useState('');
    const [loading,setLoading]=useState(false);
    const [previous,setPrevious]=useState<string>();
    function insert(prefix:string,sample:string,suffix='',block=false){
        const node=field.current!;
        const start=node.selectionStart,end=node.selectionEnd;
        const selected=text.slice(start,end)||sample;
        const before=text.slice(0,start)+(block&&start?'\n\n':'');
        const value=prefix==='- '?selected.split('\n').map(line=>'- '+line).join('\n'):prefix+selected+suffix;
        change(before+value+(block?'\n\n':'')+text.slice(end));
        requestAnimationFrame(()=>{node.focus();node.setSelectionRange(before.length+prefix.length,before.length+value.length-suffix.length)});
    }
    async function run(action:()=>Promise<void>){
        setLoading(true);setStatus('');
        try {await action()} catch(e){setStatus(e instanceof Error?e.message:'Could not import.')}
        finally {setLoading(false)}
    }
    return <section className={styles.panel}>
        <details>
            <summary>Import from Sangeeth Mahal</summary>
            <div className={styles.panel} style={{marginTop:12}}>
                <div className={styles.row}>
                    <input aria-label="Product URL" style={{flex:1}} placeholder="Paste a Sangeeth Mahal product link" value={link}
                        disabled={loading} onChange={e=>{setLink(e.target.value);setSource(undefined);setStatus('')}}
                        onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}}/>
                    <button type="button" disabled={!link||loading||busy} onClick={()=>run(async()=>{setSource(undefined);setSource(await (await request(link.trim())).json())})}>Preview listing</button>
                </div>
                <label>Or load the JSON from your catalogue review
                    <input type="file" accept=".json" style={{display:'block',width:'100%'}} disabled={loading||busy} onChange={e=>{
                        const file=e.target.files?.[0];e.target.value='';if(!file)return;
                        run(async()=>{
                            setSource(undefined);
                            const rows=JSON.parse(await file.text());
                            const item=rows.find((r:{ids:string[];copy:string;picture:string})=>r.ids.includes(productId)&&(r.copy==='Use draft'||r.picture==='Use new photo'));
                            if(!item)throw Error('No approved choices for this inventory ID.');
                            const listing:Listing={title:item.title,description:'',images:[]};
                            if(item.copy==='Use draft')listing.description=item.lead+'\n\n### Key features\n\n'+item.features.map((v:string)=>'- '+v).join('\n');
                            if(item.picture==='Use new photo'){
                                // Keep approved copy available when the source is temporarily offline.
                                setSource({...listing});
                                const page:Listing=await (await request(item.source)).json();
                                const match=page.images.find(img=>new URL(img).pathname.split('/').pop()===new URL(item.photo).pathname.split('/').pop());
                                if(match)listing.images=[match];else setStatus('Photo has changed. Check the source listing.');
                            }
                            setSource(listing);
                        });
                    }}/>
                </label>
                {loading&&<span>Loading…</span>}
                <span role="status">{status}</span>
                {source&&<>
                    <strong>{source.title}</strong>
                    <small>Check model, finish and included items. Save the product to publish your changes.</small>
                    {source.description&&<><aside><ProductDescription text={source.description}/></aside>
                        <button type="button" disabled={loading||busy} onClick={()=>{setPrevious(text);change(source.description);setStatus('Description copied to the editor.')}}>Use this description</button></>}
                    <div className={styles.row}>{source.images.map((url,i)=>
                        <button type="button" key={url} disabled={loading||busy} onClick={()=>run(async()=>{
                            const blob=await (await request(url,true)).blob();
                            await upload([new File([blob],'mahal.'+blob.type.split('/')[1],{type:blob.type})]);
                            setStatus('Photo added to gallery. Choose Set Cover to feature it.');
                        })}>
                            <Image unoptimized src={url} alt={'Photo '+(i+1)} width={110} height={110} style={{objectFit:'contain',background:'white'}}/>
                            Add photo {i+1}
                        </button>)}</div>
                </>}
            </div>
        </details>
        <label htmlFor="description">Description</label>
        <div className={styles.row}>
            {(['Bold','Italic','Heading','Subheading','Bullets','Specifications'] as const).map((label,i)=>
                <button type="button" key={label} onClick={()=>[
                    ()=>insert('**','Bold text','**'),()=>insert('*','Italic text','*'),
                    ()=>insert('### ','Heading','',true),()=>insert('#### ','Subheading','',true),
                    ()=>insert('- ','Feature','',true),()=>insert('| Specification | Details |\n| --- | --- |\n| ','Material | Value',' |',true)
                ][i]()}>{label}</button>)}
            {previous!==undefined&&<button type="button" onClick={()=>{change(previous);setPrevious(undefined)}}>Undo import</button>}
        </div>
        <textarea ref={field} id="description" value={text} rows={9} onChange={e=>change(e.target.value)}/>
        <small>Live description preview</small>
        <aside><ProductDescription text={text||'Start typing to preview your description.'}/></aside>
    </section>;
}
