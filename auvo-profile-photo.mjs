// Local, bounded compression for ordinary photos. Safari may return PNG when asked
// to encode WebP, so detect the actual output and use JPEG instead. Never upload an original.
import {validProfilePhoto,PROFILE_PHOTO_MAX} from './auvo-private-profile.mjs?v=24';
export const PROFILE_ORIGINAL_MAX=30*1024*1024;
const formats=['image/webp','image/jpeg'];
const quality=[.88,.76,.64,.50,.36,.23];
const dimensions=[192,160,128,96,72,56];
export function encodeProfilePhoto(im,makeCanvas=()=>document.createElement('canvas')){
 const width=im.naturalWidth||im.width,height=im.naturalHeight||im.height;
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1)throw Error('This photo could not be opened.');
 if(width*height>65000000)throw Error('This photo is extremely large. Choose the regular photo version or a screenshot.');
 for(const dimension of dimensions){
  const c=makeCanvas();c.width=dimension;c.height=dimension;const ctx=c.getContext('2d');if(!ctx)throw Error('Image conversion is unavailable in this browser.');
  // Keep the full photo visible without stretching; neutral background also works with JPEG.
  ctx.fillStyle='#fffaf2';ctx.fillRect(0,0,dimension,dimension);
  const scale=Math.min(dimension/width,dimension/height),w=width*scale,h=height*scale;
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(im,(dimension-w)/2,(dimension-h)/2,w,h);
  for(const q of quality)for(const fmt of formats){
   let data;try{data=c.toDataURL(fmt,q);}catch{continue;}
   if(data.startsWith('data:'+fmt+';base64,')&&data.length<=PROFILE_PHOTO_MAX&&validProfilePhoto(data))return data;
  }
 }
 throw Error('Unable to compress this photo on this device. Try a JPEG or a screenshot of your photo.');
}
export async function prepareProfilePhoto(file){
 if(!file||!file.size||file.size>PROFILE_ORIGINAL_MAX)throw Error('Choose a photo under 30 MB.');
 const type=String(file.type??'').toLowerCase(),name=String(file.name??'').toLowerCase();
 if(!['image/jpeg','image/jpg','image/png','image/x-png','image/webp','image/heic','image/heif','image/heic-sequence','image/heif-sequence'].includes(type)&&!((type===''||type==='application/octet-stream')&&/\.(?:jpe?g|png|webp|hei[cf])$/.test(name)))throw Error('Choose a JPEG, PNG, WebP or an iPhone photo.');
 const url=URL.createObjectURL(file);
 try{
  const im=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('This photo format cannot be opened on this device. Try a JPEG or a screenshot of the photo.'));i.src=url;});
  return encodeProfilePhoto(im);
 }finally{URL.revokeObjectURL(url);}
}
