// Original, unmodified artwork. Coordinates are calibrated on a 650 x 433 reference for each design.
import {uid,validateText} from './core.mjs?v=31';
const layout={
 ninja:{title:'Ninja Master',name:[325,241,386,41,'#522411'],reason:[325,306,380,17,'#ffe7ae'],date:[183,324,142,14,'#ffe7ae']},
 ai:{title:'AI Future',name:[325,219,338,39,'#2d2159'],reason:[325,282,370,17,'#301c58'],date:[196,320,125,14,'#412765']},
 nature:{title:'Nature & Growth',name:[325,219,344,39,'#15473c'],reason:[325,290,364,17,'#184e40'],date:[202,326,128,14,'#184c40']},
 science:{title:'Science Lab',name:[325,222,340,39,'#1d3865'],reason:[325,290,350,17,'#19345c'],date:[250,326,90,12,'#233a66']},
 cosmic:{title:'Cosmic Explorer',name:[325,223,305,37,'#482657'],reason:[325,287,350,17,'#fff4dc'],date:[199,326,131,14,'#ffeabf']}
};
export const certificateTemplates=Object.entries(layout).map(([id,x])=>({id,title:x.title,src:'certificate_'+id+'.png'}));
export function certificateDraft(s,data){
 const st=s.students.find(x=>x.id===data.studentId&&x.active!==false);
 if(!st)throw Error('Choose an active student.');
 if(!Object.hasOwn(layout,data.template))throw Error('Choose a certificate design.');
 const reason=validateText(data.reason,96),name=validateText(st.name,120);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(data.date)||isNaN(Date.parse(data.date+'T00:00:00Z'))||new Date(data.date+'T00:00:00Z').toISOString().slice(0,10)!==data.date)throw Error('Choose a valid date.');
 return {studentId:st.id,name,template:data.template,reason,date:data.date};
}
export function issueCertificate(s,d){
 const clean=certificateDraft(s,d);
 // Preserve the student's name as it was displayed when the certificate was issued.
 if(d.name!==undefined&&d.name!==clean.name)throw Error('Student name changed. Preview the certificate again.');
 s.certificates??=[];
 const identical=s.certificates.find(c=>!c.revoked&&c.studentId===clean.studentId&&c.template===clean.template&&c.reason===clean.reason&&c.date===clean.date&&c.name===clean.name);
 if(identical)return identical;
 const c={...clean,id:uid(),issuedAt:new Date().toISOString(),revoked:false};s.certificates.push(c);return c;
}
export function revokeCertificate(s,id,revoked=true){const c=(s.certificates??[]).find(c=>c.id===id);if(!c)throw Error('Certificate unavailable.');c.revoked=!!revoked;return c;}
export function certificateProjection(s,studentId){return (s.certificates??[]).filter(c=>c.studentId===studentId&&!c.revoked&&!c.termArchiveId).map(c=>({id:c.id,kind:'certificate',category:'Certificate',title:layout[c.template].title,chapter:'',url:'',studentName:c.name,template:c.template,reason:c.reason,date:c.date,issuedAt:c.issuedAt}));}
export function certificateImage(c){const x=layout[c.template];if(!x)throw Error('Unknown certificate template.');return 'certificate_'+c.template+'.png';}
function loadImage(src){return new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Certificate artwork could not load.'));i.src=src;});}
function fit(c,text,box,font,scale){
 let [x,y,w,size,color]=box;
 c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';
 // fit without truncating or distorting the supplied name.
 c.font=font.replace('%',(size*scale).toFixed(1));let n=size*scale;
 while(c.measureText(text).width>w*scale&&n>12){n-=1;c.font=font.replace('%',n.toFixed(1));}
 c.fillText(text,x*scale,y*scale,w*scale);
}
export async function renderCertificate(cert){
 const t=layout[cert.template];if(!t)throw Error('Choose a certificate template.');
 if(document.fonts){await Promise.all([document.fonts.load('700 60px Caveat'),document.fonts.load('400 38px "Patrick Hand"')]);}
 const im=await loadImage(certificateImage(cert)),canvas=document.createElement('canvas');
 // Preserve original artwork without stretching; high-resolution text at original source resolution.
 canvas.width=im.naturalWidth;canvas.height=im.naturalHeight;
 const c=canvas.getContext('2d');c.drawImage(im,0,0);
 const scale=canvas.width/650,name=cert.name??cert.studentName;
 fit(c,name,t.name,'700 %px Caveat',scale);
 fit(c,cert.reason,t.reason,'400 %px "Patrick Hand"',scale);
 const formatted=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(cert.date+'T00:00:00Z'));
 fit(c,formatted,t.date,'400 %px "Patrick Hand"',scale);
 return canvas;
}
export function certificateFileName(cert,ext){return 'AUVO_Certificate_'+String(cert.name??cert.studentName).trim().replace(/[\\/<>:"|?*\x00-\x1f]/g,'_').slice(0,70)+'.'+ext}
