// No service worker, background sync, or private data cache is installed.
export function isStandalone(win=window,nav=navigator){
 return nav.standalone===true||win.matchMedia?.('(display-mode: standalone)')?.matches===true;
}
export function isAppleMobile(nav=navigator){
 return /iPad|iPhone|iPod/i.test(nav.userAgent??'')||(/Mac/i.test(nav.platform??'')&&nav.maxTouchPoints>1);
}
export function setupInstall(root){
 let promptEvent=null,installed=isStandalone(),button=null;
 function mount(){
  if(installed||isStandalone()){
   root.querySelector('[data-auvo-install]')?.remove();return;
  }
  // A portal-specific manifest preserves the correct entry route.
  // The chooser page offers direct portal links instead of installing an ambiguous route.
  const manifest=document.querySelector('link[rel="manifest"]');
  const host=root.querySelector('.login')??root.querySelector('.view > .hero .hero-copy');
  if(!host||host.querySelector('[data-auvo-install]'))return;
  button=document.createElement('button');
  button.type='button';button.className='btn secondary small auvo-install';button.dataset.auvoInstall='true';
  button.textContent='Add to Home Screen';
  button.addEventListener('click',async()=>{
   if(!manifest){
    window.alert('Open your Teacher or Student portal first, then use its Add to Home Screen button.');
    return;
   }
   if(isAppleMobile()){
    window.alert('On your iPhone or iPad: open this page in Safari, tap Share, scroll to Add to Home Screen, then tap Add.');
    return;
   }
   if(promptEvent){
    const e=promptEvent;promptEvent=null;
    try{await e.prompt();const result=await e.userChoice;if(result.outcome==='accepted'){installed=true;mount()}}catch{window.alert('Open your browser menu and choose Install app or Add to Home Screen.')}
    return;
   }
   window.alert('Open your browser menu and choose Install app or Add to Home Screen. If unavailable, try Chrome or Edge.');
  });
  button.style.marginTop='8px';
  host.append(button);
 }
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;mount()});
 window.addEventListener('appinstalled',()=>{installed=true;promptEvent=null;mount()});
 window.matchMedia?.('(display-mode: standalone)')?.addEventListener?.('change',mount);
 new MutationObserver(mount).observe(root,{childList:true,subtree:true});
 mount();
}
