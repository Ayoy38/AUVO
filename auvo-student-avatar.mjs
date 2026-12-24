// Small vector UI mascots for the personal profile picker. No remote image requests.
const specs=[
 ['fox','Clever Fox','#ffcfaa','#d5773a','fox'],
 ['cat','Cosmic Cat','#e4d6ff','#7451a8','cat'],
 ['bunny','Bunny Buddy','#fde1ed','#d39bb7','bunny'],
 ['bear','Honey Bear','#ffe6b4','#a7794e','bear'],
 ['owl','Wise Owl','#d9f0e9','#77a398','owl'],
 ['panda','Panda Pal','#dfebf5','#566179','panda'],
 ['robot','Little Robot','#d9ecff','#6b99bd','robot'],
 ['astro','Star Explorer','#e9e2ff','#986fbd','astro']
];
export const studentAvatars=specs.map(([id,label])=>[id,label]);
function svgFor(spec){
 const [id,label,bg,main,type]=spec;
 const eye=(x,y)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="5.5" ry="7.5" fill="#352d48"/><circle cx="'+(x-1.5)+'" cy="'+(y-2)+'" r="1.8" fill="white"/>';
 const blush='<ellipse cx="45" cy="82" rx="8" ry="4.5" fill="#f19aa8" opacity=".55"/><ellipse cx="83" cy="82" rx="8" ry="4.5" fill="#f19aa8" opacity=".55"/>';
 const smile='<path d="M57 87 Q64 94 71 87" fill="none" stroke="#493344" stroke-width="2.3" stroke-linecap="round"/>';
 let ears='',face='',features='';
 if(type==='fox'||type==='cat'){ears='<path d="M31 51 L23 16 Q43 20 52 38 M77 38 Q94 20 105 16 L97 51" fill="'+main+'" stroke="#fff4df" stroke-width="2"/><path d="M31 25 L38 45 L46 37 M97 25 L90 45 L82 37" fill="#f7b9ad"/>';}
 if(type==='bunny'){ears='<ellipse cx="43" cy="34" rx="11" ry="30" transform="rotate(-12 43 34)" fill="'+main+'"/><ellipse cx="85" cy="34" rx="11" ry="30" transform="rotate(12 85 34)" fill="'+main+'"/><ellipse cx="43" cy="32" rx="5" ry="19" fill="#ffe9f1"/><ellipse cx="85" cy="32" rx="5" ry="19" fill="#ffe9f1"/>';}
 if(['bear','panda'].includes(type)){ears='<circle cx="32" cy="41" r="16" fill="'+main+'"/><circle cx="96" cy="41" r="16" fill="'+main+'"/><circle cx="32" cy="41" r="8" fill="#f5cca9"/><circle cx="96" cy="41" r="8" fill="#f5cca9"/>';}
 if(type==='owl')ears='<path d="M27 51 L30 25 L52 40 M76 40 L98 25 L101 51" fill="'+main+'"/>';
 if(type==='robot'){ears='<path d="M64 40 V21" stroke="#6c7fa9" stroke-width="4"/><circle cx="64" cy="17" r="7" fill="#ffe19b"/><rect x="17" y="56" width="13" height="23" rx="5" fill="#a1bad2"/><rect x="98" y="56" width="13" height="23" rx="5" fill="#a1bad2"/>';}
 if(type==='astro'){ears='<circle cx="64" cy="65" r="43" fill="#fbf7ff" stroke="#b398cb" stroke-width="4"/><rect x="21" y="59" width="10" height="20" rx="5" fill="'+main+'"/><rect x="97" y="59" width="10" height="20" rx="5" fill="'+main+'"/>';}
 const faceColor=type==='panda'?'#fffdf8':type==='bunny'?'#fff4f8':type==='astro'?'#ebbc99':type==='robot'?'#effaff':main;
 face=type==='robot'?'<rect x="29" y="37" width="70" height="66" rx="18" fill="'+faceColor+'" stroke="'+main+'" stroke-width="3"/>':'<ellipse cx="64" cy="70" rx="37" ry="34" fill="'+faceColor+'" stroke="#fff8ed" stroke-width="2"/>';
 if(type==='fox')features+='<path d="M29 65 Q45 58 64 76 Q83 58 99 65 Q98 103 64 104 Q30 103 29 65" fill="#fff0dd"/>';
 if(type==='owl')features+='<circle cx="49" cy="69" r="16" fill="#f9fbdf"/><circle cx="79" cy="69" r="16" fill="#f9fbdf"/><path d="M59 83 L69 83 L64 91Z" fill="#d98b39"/>';
 if(type==='panda')features+='<ellipse cx="50" cy="68" rx="12" ry="15" transform="rotate(18 50 68)" fill="#677083"/><ellipse cx="78" cy="68" rx="12" ry="15" transform="rotate(-18 78 68)" fill="#677083"/>';
 if(type==='bear')features+='<ellipse cx="64" cy="84" rx="18" ry="14" fill="#f9d5af"/>';
 if(type==='astro')features+='<path d="M33 57 Q45 40 71 47 L94 58 Q94 43 74 39 Q44 36 33 57" fill="#72504c"/><path d="M40 52 Q48 44 53 48" stroke="#fff9" stroke-width="3" fill="none" stroke-linecap="round"/>';
 const nose=['fox','cat','bear','panda','bunny'].includes(type)?'<path d="M60 80 Q64 77 68 80 Q64 86 60 80Z" fill="'+(type==='bunny'?'#d58aa4':'#584152')+'"/>':'';
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fffdf7"/><stop offset="1" stop-color="'+bg+'"/></linearGradient></defs><circle cx="64" cy="64" r="62" fill="url(#b)" stroke="#dbc6a0" stroke-width="2"/><path d="M13 68 Q13 24 45 15" stroke="white" stroke-width="4" fill="none" stroke-linecap="round" opacity=".65"/>'+ears+face+features+eye(50,69)+eye(78,69)+blush+nose+smile+'<path d="M104 12 L107 19 L114 22 L107 25 L104 32 L101 25 L94 22 L101 19Z" fill="#f9cf78" stroke="#fff9e0"/><circle cx="18" cy="97" r="3" fill="#fff"/><circle cx="109" cy="94" r="3" fill="#fff"/></svg>';
}
function validCustom(v){return typeof v==='string'&&v.length<=12000&&/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(v);}
export function defaultStudentAvatar(id){let n=0;for(const c of String(id??''))n=(n*31+c.charCodeAt(0))>>>0;return specs[n%specs.length][0];}
export function studentAvatarChoice(st){return st?.avatar?.type==='custom'&&validCustom(st.avatar.image)?'custom':specs.some(x=>x[0]===st?.avatar?.type)?st.avatar.type:defaultStudentAvatar(st?.id);}
export function studentAvatarSrc(st){const type=studentAvatarChoice(st);if(type==='custom')return st.avatar.image;return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svgFor(specs.find(x=>x[0]===type)??specs[0]));}
export function setStudentAvatar(s,id,type,image=''){
 const st=s.students.find(x=>x.id===id);if(!st)throw Error('Student not found.');
 if(type==='custom'){if(!image&&st.avatar?.type==='custom')image=st.avatar.image;if(!validCustom(image))throw Error('Choose a small avatar illustration.');st.avatar={type,image};}
 else {if(!specs.some(x=>x[0]===type))throw Error('Choose a valid avatar.');st.avatar={type};}
 return st.avatar;
}
export function personalAvatarProjection(st){const type=studentAvatarChoice(st);return type==='custom'?{type,image:st.avatar.image}:{type};}
