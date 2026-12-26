import {FILE_CHUNK,prepareFile,assembleFile} from './auvo-library.mjs?v=17';
import {cairoDate} from './auvo-daily.mjs?v=17';
export const PAPER_MAX=1024*1024;
export async function preparePaper(file){
 if(!file||!Number.isInteger(file.size)||file.size<1)throw Error('Choose a clear photo or PDF up to 1 MB.');
 const image=/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name??'')||/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type??'');
 if(file.size>PAPER_MAX||/\.(heic|heif)$/i.test(file.name??'')){
  // Compress an oversized photo locally. PDF data is never modified; no external upload service.
  if(!image||typeof document==='undefined'||file.size>20*1024*1024)throw Error('Choose a clear photo or PDF up to 1 MB. Crop or compress a larger image first.');
  const url=URL.createObjectURL(file);try{
   const im=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Use a JPG or PNG photo or a PDF.'));i.src=url;});
   if(im.width*im.height>60000000)throw Error('Crop the image to a smaller area.');
   const c=document.createElement('canvas');
   for(const max of [2000,1600,1280]){
    const r=Math.min(1,max/Math.max(im.width,im.height));c.width=Math.max(1,Math.round(im.width*r));c.height=Math.max(1,Math.round(im.height*r));
    const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);
    for(const quality of [.93,.84,.72]){const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',quality));if(blob&&blob.size<=PAPER_MAX){const name=String(file.name??'paper').replace(/\.[^.]+$/,'')+'.jpg';return prepareFile(new File([blob],name,{type:'image/jpeg'}));}}
   }
   throw Error('This photo is too large. Crop to the paper or send a smaller photo.');
  }finally{URL.revokeObjectURL(url);}
 }
 if(!/\.(pdf|jpe?g|png|webp)$/i.test(file.name??''))throw Error('Use a PDF, JPG, PNG or WEBP photo.');
 return prepareFile(file);
}
export async function readPaper(meta,parts){
 if(meta.size<1||meta.size>PAPER_MAX||!['application/pdf','image/jpeg','image/png','image/webp'].includes(meta.mime))throw Error('Invalid paper upload.');
 const blob=await assembleFile(meta,parts),header=new Uint8Array(await blob.slice(0,12).arrayBuffer()),ascii=String.fromCharCode(...header);
 const valid=meta.mime==='application/pdf'?ascii.startsWith('%PDF-'):meta.mime==='image/png'?header[0]===137&&ascii.slice(1,4)==='PNG':meta.mime==='image/jpeg'?header[0]===255&&header[1]===216:ascii.startsWith('RIFF')&&ascii.slice(8,12)==='WEBP';
 if(!valid)throw Error('Paper contents do not match their declared file type.');
 return blob;
}
export function paperStatus(a,paper,now=Date.now()){
 if(!paper)return a.dueDate&&cairoDate(now)>a.dueDate?'Not submitted · Missing':'Awaiting submission';
 return a.dueDate&&cairoDate(paper.submittedAt)>a.dueDate?'Submitted late':'Submitted on time';
}
export function paperMeta(data,storageUid){
 return {fileName:data.fileName,mime:data.mime,size:data.size,count:data.count,hash:data.hash,submittedAt:data.submittedAt?.toMillis()??0,storageUid};
}
