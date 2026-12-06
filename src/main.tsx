import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import './map.css';
import './redesign.css';
import './flight-tools.css';
import './hud.css';
import './public.css';
import './aeris-glass.css';
import './frontend-liquid-glass.css';
import './visual-redesign.css';
import './mobile-experience.css';
import './home.css';
import './wx.css';
import './phone.css';
import './motion.css';
import App from './App';
if(__PRIVATE__){
 document.documentElement.classList.add('private-build');document.title='Aeris Private';
 document.querySelectorAll<HTMLLinkElement>('link[rel="icon"],link[rel="shortcut icon"]').forEach(link=>{link.href=`${import.meta.env.BASE_URL}favicon-private.svg`});
 const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(!reduce&&!sessionStorage.getItem('aeris-private-intro')){
  sessionStorage.setItem('aeris-private-intro','1');
  const intro=document.createElement('div');intro.className='privIntro';intro.setAttribute('aria-hidden','true');
  intro.innerHTML='<svg viewBox="0 0 128 128" fill="none"><ellipse class="pRing" cx="64" cy="74" rx="44" ry="14" transform="rotate(-14 64 74)"/><path class="pA" d="M30 100 64 26 98 100"/><g class="pLock"><circle cx="104" cy="64" r="15"/><rect x="97.5" y="63" width="13" height="10" rx="2.4"/><path d="M100.2 63v-3.2a3.8 3.8 0 0 1 7.6 0V63"/></g></svg><span>Private</span>';
  document.body.appendChild(intro);
  intro.addEventListener('animationend',event=>{if((event as AnimationEvent).animationName==='pvOut')intro.remove()});
  window.setTimeout(()=>intro.remove(),4000);
 }
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
const staleChunkRetryKey='aeris:stale-chunk-retry';
window.addEventListener('vite:preloadError',event=>{
  try{if(sessionStorage.getItem(staleChunkRetryKey)==='1')return}catch{}
  event.preventDefault();
  try{sessionStorage.setItem(staleChunkRetryKey,'1')}catch{}
  const refreshUrl=new URL(window.location.href);
  refreshUrl.searchParams.set('_aeris_refresh',String(Date.now()));
  window.location.replace(refreshUrl.toString());
});
if('serviceWorker'in navigator&&import.meta.env.PROD)window.addEventListener('load',()=>navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`,{updateViaCache:'none'}).catch(()=>{}));
