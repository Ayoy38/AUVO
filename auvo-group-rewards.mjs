import {uid,validateText} from './core.mjs?v=24';
import {groupNames} from './auvo-groups.mjs?v=24';
import {cairoDate} from './auvo-daily.mjs?v=24';
export const avatarOptions=[
 ['mascot','AUVO Mascot','auvo-mascot.png'],
 ['explorers','Star Explorers','icon-progress.png'],
 ['scientists','Science Crew','icon-ai-studio.png'],
 ['scholars','Cosmic Scholars','icon-certificates.png'],
 ['champions','Team Champions','icon-dashboard.png']
];
export const groupRewardOptions=['Team Star','Game Pass','Bonus Challenge','Team Champion','Mystery Reward'];
const profiles=s=>s.groupProfiles??[];
const find=(s,g)=>profiles(s).find(p=>p.group===g);
function group(s,g){if(!groupNames(s).includes(g))throw Error('Group unavailable.');return g;}
function validCustom(v){return typeof v==='string'&&v.length<=22000&&/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(v)}
export function groupAvatarSrc(p){if(p?.avatar==='custom'&&validCustom(p.image))return p.image;return avatarOptions.find(x=>x[0]===p?.avatar)?.[2]??avatarOptions[0][2];}
function ensure(s,g){group(s,g);let p=find(s,g);if(!p){p={group:g,avatar:'mascot',rewards:[]};(s.groupProfiles??=[]).push(p);}return p;}
export function setGroupIdentity(s,g,{avatar,image=''}){
 group(s,g);if(avatar!=='custom'&&!avatarOptions.some(x=>x[0]===avatar))throw Error('Choose an avatar.');
 const prior=find(s,g);if(avatar==='custom'&&!image&&prior?.avatar==='custom')image=prior.image;
 if(avatar==='custom'&&!validCustom(image))throw Error('Choose a small illustration for this group.');
 const p=ensure(s,g);p.avatar=avatar;if(avatar==='custom')p.image=image;else delete p.image;return p;
}
// Decode locally and resize; discard the original file and metadata.
export async function prepareGroupAvatar(file,{dimension=180,maxDataLength=22000}={}){
 if(!file||file.size<1||file.size>5*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Choose a PNG, JPG or WEBP illustration up to 5 MB.');
 const url=URL.createObjectURL(file);try{
  const im=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Image could not be opened.'));i.src=url;});
  if(im.width*im.height>30000000)throw Error('Choose a smaller image.');
  const c=document.createElement('canvas');c.width=c.height=dimension;const ctx=c.getContext('2d'),r=Math.min(dimension/im.width,dimension/im.height),w=im.width*r,h=im.height*r;
  ctx.drawImage(im,(dimension-w)/2,(dimension-h)/2,w,h);for(let q=.88;q>=.3;q-=.12){const v=c.toDataURL('image/webp',q);if(validCustom(v)&&v.length<=maxDataLength)return v;}throw Error('Image is too detailed; use a simpler illustration.');
 }finally{URL.revokeObjectURL(url);}
}
export function awardGroupReward(s,g,{title,reason},today=cairoDate()){
 group(s,g);const clean=validateText(title,80),note=String(reason??'').trim();if(note.length>160)throw Error('Keep the reward reason under 160 characters.');
 const p=ensure(s,g);if(p.rewards.filter(r=>!r.termArchiveId).length>=60)throw Error('Reward history is full. Remove old revoked rewards before adding more.');
 const reward={id:uid(),title:clean,reason:note,date:today,createdAt:new Date().toISOString(),revoked:false};p.rewards.push(reward);return reward;
}
export function revokeGroupReward(s,g,id){const p=find(s,group(s,g)),r=p?.rewards.find(x=>x.id===id);if(!r)throw Error('Reward not found.');r.revoked=true;}
export function groupIdentity(s,g){const p=find(s,g);return p?{group:g,avatar:p.avatar,image:p.image??'',rewards:p.rewards.filter(r=>!r.revoked&&!r.termArchiveId).map(({id,title,reason,date,createdAt})=>({id,title,reason,date,createdAt}))}:null;}
