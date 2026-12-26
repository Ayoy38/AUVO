// Small files are stored as bounded, private byte chunks in the existing Spark Firestore.
import {uid,validateText} from './core.mjs?v=22';
import {targetInfo} from './auvo-academic.mjs?v=22';
export const FILE_CHUNK=512*1024,FILE_MAX=4*1024*1024,LIBRARY_MAX=32*1024*1024;
const fileTypes={pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',txt:'text/plain'};
export const categories=['Interactive Website','Video','Revision','Worksheet','Model Answer','Presentation','Notes','Other'];
function fileType(name){return fileTypes[String(name).split('.').pop().toLowerCase()]}
export async function prepareFile(file){
 if(!file||!Number.isInteger(file.size)||file.size<1||file.size>FILE_MAX)throw Error('Choose a file up to 4 MB. Use a link for larger files.');
 const name=String(file.name??'').replace(/[\\/<>:"|?*\x00-\x1f]/g,'_').trim().slice(0,160),mime=fileType(name);
 if(!mime)throw Error('Supported formats: PDF, DOCX, PPTX, PNG, JPG, WEBP and TXT.');
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(bytes.length!==file.size)throw Error('File size changed. Select the file again.');
 const h=Array.from(bytes.slice(0,12)),ascii=String.fromCharCode(...h);
 const valid=mime==='application/pdf'?ascii.startsWith('%PDF-'):mime.includes('openxmlformats')?h[0]===80&&h[1]===75&&h[2]===3&&h[3]===4:mime==='image/png'?h[0]===137&&ascii.slice(1,4)==='PNG':mime==='image/jpeg'?h[0]===255&&h[1]===216:mime==='image/webp'?ascii.startsWith('RIFF')&&ascii.slice(8,12)==='WEBP':!bytes.includes(0);
 if(!valid)throw Error('The file content does not match its extension.');
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 const hash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
 let chunks=[];for(let i=0;i<bytes.length;i+=FILE_CHUNK)chunks.push(bytes.slice(i,i+FILE_CHUNK));
 return {id:uid(),fileName:name,mime,size:bytes.length,count:chunks.length,hash,chunks};
}
export function materialDetails(s,d){
 const info=targetInfo(s,d.target,d.excludedIds??[]);
 if(!categories.includes(d.category))throw Error('Choose a category.');
 return {...info,title:validateText(d.title),chapter:validateText(d.chapter,120),category:d.category,createdAt:new Date().toISOString(),published:!!d.published};
}
export function makeFileMaterial(s,d,file){
 const info=materialDetails(s,d);
 return {...info,id:file.id,kind:'file',fileName:file.fileName,mime:file.mime,size:file.size,count:file.count,hash:file.hash};
}
export function makeLinkMaterial(s,d){
 const info=materialDetails(s,d),url=new URL(d.url);
 if(url.protocol!=='https:'||url.username||url.password||url.href.length>1800)throw Error('Use a valid HTTPS link.');
 return {...info,id:uid(),kind:'link',url:url.href};
}
export function materialVisible(m,student){return m.published!==false&&(Array.isArray(m.memberIds)?m.memberIds.includes(student.id):m.group===student.group)}
export function safeMaterial(m){
 const v={id:m.id,title:m.title,chapter:m.chapter,category:m.category,kind:m.kind??'link',createdAt:m.createdAt??''};
 return m.kind==='file'?{...v,fileName:m.fileName,mime:m.mime,size:m.size,count:m.count,hash:m.hash}:{...v,url:m.url};
}
export function fileAcl(m){return {published:m.published!==false,memberIds:m.memberIds??[]}}
export async function assembleFile(meta,parts){
 if(parts.length!==meta.count||meta.count<1||meta.size>FILE_MAX)throw Error('File is incomplete.');
 const ordered=[...parts].sort((a,b)=>a.index-b.index),bytes=new Uint8Array(meta.size);let offset=0;
 for(let i=0;i<ordered.length;i++){const p=ordered[i];if(p.index!==i||!p.bytes.length||p.bytes.length>FILE_CHUNK||offset+p.bytes.length>meta.size)throw Error('File is incomplete.');bytes.set(p.bytes,offset);offset+=p.bytes.length;}
 if(offset!==meta.size)throw Error('File is incomplete.');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 if(hash!==meta.hash)throw Error('File integrity check failed.');
 return new Blob([bytes],{type:meta.mime});
}
