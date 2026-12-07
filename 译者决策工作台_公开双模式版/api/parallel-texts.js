'use strict';
const languages={中文:'zh',英语:'en',日语:'ja',法语:'fr',德语:'de'};
const plain=value=>String(value||'').replace(/<[^>]+>/g,' ').replace(/&(?:nbsp|amp|quot|lt|gt);/g,token=>({
 '&nbsp;':' ','&amp;':'&','&quot;':'"','&lt;':'<','&gt;':'>'
}[token])).replace(/\s+/g,' ').trim();

async function wiki(query,lang,signal){
 const base='https://'+lang+'.wikipedia.org';
 const url=new URL('/w/api.php',base);
 url.search=new URLSearchParams({action:'query',list:'search',format:'json',srlimit:'4',srsearch:query});
 const response=await fetch(url,{signal,headers:{'User-Agent':'Transhelper/1.0 (translator-workplace.vercel.app)'}});
 if(!response.ok)throw Error('Wikipedia 检索暂不可用');
 const data=await response.json();
 return (data.query?.search||[]).filter(row=>Number.isInteger(row.pageid)&&plain(row.title)).map(row=>({
  title:plain(row.title),url:base+'/?curid='+row.pageid,publisher:'Wikipedia',excerpt:plain(row.snippet).slice(0,600)
 }));
}
async function papers(query,signal){
 const url=new URL('https://api.crossref.org/works');
 url.search=new URLSearchParams({'query.bibliographic':query,rows:'4',select:'DOI,title,publisher,abstract'});
 const response=await fetch(url,{signal});
 if(!response.ok)throw Error('Crossref 检索暂不可用');
 const data=await response.json();
 return (data.message?.items||[]).filter(row=>/^10\.\d{4,9}\/[\w.()/:;+-]+$/i.test(row.DOI)&&plain(row.title?.[0])).map(row=>({
  title:plain(row.title[0]),url:'https://doi.org/'+row.DOI.split('/').map(encodeURIComponent).join('/'),
  publisher:plain(row.publisher)||'Crossref',excerpt:plain(row.abstract).slice(0,600)
 }));
}
module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'仅支持 POST。'});
 if(Number(req.headers['content-length'])>5000)return res.status(413).json({error:'检索词过长。'});
 let body;
 try{body=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{return res.status(400).json({error:'检索格式有误。'});}
 const queries=Array.isArray(body?.queries)?body.queries.filter(q=>typeof q==='string'&&q.trim()&&q.length<=150).slice(0,2):[];
 if(!queries.length)return res.status(400).json({error:'请提供检索词。'});
 const signal=AbortSignal.timeout(7500),lang=Object.hasOwn(languages,body.language)?languages[body.language]:'en';
 const found=await Promise.allSettled([wiki(queries[0],lang,signal),papers(queries[1]||queries[0],signal)]);
 if(found.every(result=>result.status==='rejected'))return res.status(502).json({error:'公开资料索引暂不可用，请稍后重试。'});
 const items=found.flatMap(result=>result.status==='fulfilled'?result.value:[]);
 return res.status(200).json({sources:[...new Map(items.map(item=>[item.url,item])).values()]});
};
