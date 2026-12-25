// Card is generated privately on the teacher's device. QR contains URL only.
const W=1440,H=960;
const image=src=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=src});
function rounded(c,x,y,w,h,r,fill,stroke,width=2){c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}}
function text(c,t,x,y,size,font,color,align='left',width=Infinity){c.font=font.replace('%',size);c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;let n=size;while(c.measureText(t).width>width&&n>24){n-=2;c.font=font.replace('%',n)}c.fillText(t,x,y)}
function contain(c,im,x,y,w,h){const a=Math.min(w/im.naturalWidth,h/im.naturalHeight);const iw=im.naturalWidth*a,ih=im.naturalHeight*a;c.drawImage(im,x+(w-iw)/2,y+(h-ih)/2,iw,ih)}
function cover(c,im,x,y,w,h){let r=Math.max(w/im.naturalWidth,h/im.naturalHeight);c.drawImage(im,x+(w-im.naturalWidth*r)/2,y+(h-im.naturalHeight*r)/2,im.naturalWidth*r,im.naturalHeight*r)}
export function studentPageUrl(base=location.href){const url=new URL('student-live.html',base);url.search='';url.hash='';return url.href}
export async function makeLoginCard({name,code,secret,qrUrl=studentPageUrl()}){
 if(!name||!code||!secret)throw Error('Missing login card information.');
 const [{default:qrcode},bg,logo,mascot]=await Promise.all([import('./qrcode.mjs'),image('student-login-landscape.webp'),image('auvo-logo.png'),image('auvo-mascot.png')]);
 if(document.fonts){await Promise.allSettled([document.fonts.load('700 64px Caveat'),document.fonts.load('400 38px "Patrick Hand"')])}
 let canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;let c=canvas.getContext('2d');
 cover(c,bg,0,0,W,H);c.fillStyle='#25123d55';c.fillRect(0,0,W,H);
 rounded(c,28,28,W-56,H-56,48,'#3d2059b0','#ffe1a1',7);
 rounded(c,41,41,W-82,H-82,38,null,'#f7c5f499',2);
 // logo and card title
 contain(c,logo,42,44,455,198);
 text(c,'Your AUVO Adventure',1380,107,75,"700 %px Caveat",'#ffe4ad','right',805);
 text(c,'PRIVATE STUDENT LOGIN CARD',1380,170,39,"400 %px Patrick Hand",'#f7dafa','right',805);
 c.strokeStyle='#eed4ff88';c.lineWidth=2;c.beginPath();c.moveTo(66,248);c.lineTo(W-66,248);c.stroke();
 rounded(c,64,270,842,150,26,'#4b286dbc','#e9c7ff',3);
 text(c,'EXPLORER',96,310,34,"400 %px Patrick Hand",'#f1c3f7');
 text(c,name,96,365,68,"700 %px Caveat",'#fff0be','left',780);
 rounded(c,64,442,402,188,28,'#6f40a5dd','#f5cbff',3);
 rounded(c,482,442,424,188,28,'#6f40a5dd','#f5cbff',3);
 text(c,'Student code',265,485,40,"400 %px Patrick Hand",'#fbe4fc','center');
 text(c,code,265,555,82,"400 %px Patrick Hand",'#fff0aa','center',360);
 text(c,'Password',694,485,40,"400 %px Patrick Hand",'#fbe4fc','center');
 text(c,secret,694,555,76,"400 %px Patrick Hand",'#fff0aa','center',382);
 rounded(c,930,270,440,476,29,'#fff8ee','#ffdc9f',5);
 const qr=qrcode(0,'M');qr.addData(String(qrUrl));qr.make();const n=qr.getModuleCount(),cell=Math.floor(370/(n+8)),size=cell*(n+8),x=930+(440-size)/2,y=295+(375-size)/2;
 c.fillStyle='#fff';c.fillRect(x,y,size,size);c.fillStyle='#261c3d';
 for(let r=0;r<n;r++)for(let col=0;col<n;col++)if(qr.isDark(r,col))c.fillRect(x+(col+4)*cell,y+(r+4)*cell,cell,cell);
 text(c,'Scan to open AUVO',1150,700,43,"400 %px Patrick Hand",'#392252','center',400);
 text(c,'Keep your login card private.',75,687,44,"400 %px Patrick Hand",'#fff0cf','left',820);
 text(c,'With love, Ayoya ♡',75,752,61,"700 %px Caveat",'#ffdc9f','left',820);
 contain(c,mascot,1070,700,260,205);
 text(c,'One world. Every little mind.',75,847,38,"400 %px Patrick Hand",'#f3d4ff','left',900);
 return canvas;
}
export function cardFileName(name,ext){return 'AUVO_Login_'+String(name).trim().replace(/[\\/<>:"|?*\x00-\x1f]/g,'_').slice(0,70)+'.'+ext}
export const canvasBlob=(c,type='image/png')=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Cannot create image.')),type,.98));
export function downloadBlob(blob,filename){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000)}
// Single printable 6 x 4 inch card, with embedded high resolution JPEG.
export async function cardPdf(canvas,{pageWidth=432,pageHeight=288,margin=0}={}){
 const jpg=new Uint8Array(await (await canvasBlob(canvas,'image/jpeg')).arrayBuffer()), enc=new TextEncoder(),parts=[],offsets=[0];let offset=0;
 const append=x=>{let b=typeof x==='string'?enc.encode(x):x;parts.push(b);offset+=b.length};
 const obj=(i,body)=>{offsets[i]=offset;append(i+' 0 obj\n'+body+'\nendobj\n')};
 const ratio=Math.min((pageWidth-2*margin)/canvas.width,(pageHeight-2*margin)/canvas.height),w=canvas.width*ratio,h=canvas.height*ratio,x=(pageWidth-w)/2,y=(pageHeight-h)/2;
 append('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+pageWidth+' '+pageHeight+'] /Resources << /XObject << /Card 4 0 R >> >> /Contents 5 0 R >>');
 offsets[4]=offset;append('4 0 obj\n<< /Type /XObject /Subtype /Image /Width '+canvas.width+' /Height '+canvas.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n');append(jpg);append('\nendstream\nendobj\n');
 const stream='q '+w.toFixed(3)+' 0 0 '+h.toFixed(3)+' '+x.toFixed(3)+' '+y.toFixed(3)+' cm /Card Do Q\n';obj(5,'<< /Length '+enc.encode(stream).length+' >>\nstream\n'+stream+'endstream');
 const xref=offset;append('xref\n0 6\n0000000000 65535 f \n');for(let i=1;i<=5;i++)append(String(offsets[i]).padStart(10,'0')+' 00000 n \n');append('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(parts,{type:'application/pdf'})
}
