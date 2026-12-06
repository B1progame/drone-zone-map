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
 {const b=import.meta.env.BASE_URL;
  document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')?.setAttribute('href',`${b}icons/private-apple-touch-icon.png`);
  document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.setAttribute('href',`${b}manifest-private.webmanifest`);
  const t=document.createElement('meta');t.name='apple-mobile-web-app-title';t.content='Aeris Private';document.head.appendChild(t)}
 document.querySelectorAll<HTMLLinkElement>('link[rel="icon"],link[rel="shortcut icon"]').forEach(link=>{link.href=`${import.meta.env.BASE_URL}favicon-private.svg`});
 const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(false){
  sessionStorage.setItem('aeris-private-intro','1');
  const intro=document.createElement('div');intro.className='privIntro';intro.setAttribute('aria-hidden','true');
  intro.innerHTML='<div class="pvAurora"><i></i><i></i><i></i></div><div class="pvSweep"></div><svg viewBox="-24 -24 176 176" fill="none"><defs><linearGradient id="pvg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffb84d"/><stop offset=".5" stop-color="#ff6a7c"/><stop offset="1" stop-color="#9b7bff"/></linearGradient><linearGradient id="pva" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4dc"/><stop offset=".55" stop-color="#ffb84d"/><stop offset="1" stop-color="#ff6a7c"/></linearGradient></defs><circle class="pvRip r1" cx="64" cy="64" r="20"/><circle class="pvRip r2" cx="64" cy="64" r="20"/><ellipse class="pvOrb o3" cx="64" cy="74" rx="44" ry="14" transform="rotate(106 64 74)"/><ellipse class="pvOrb o2" cx="64" cy="74" rx="44" ry="14" transform="rotate(46 64 74)"/><ellipse class="pvOrb o1" cx="64" cy="74" rx="44" ry="14" transform="rotate(-14 64 74)"/><path class="pvA" d="M30 100 64 26 98 100"/><circle class="pvShock" cx="104" cy="64" r="15"/><g class="pvLock"><circle cx="104" cy="64" r="15"/><rect x="97.5" y="63" width="13" height="10" rx="2.4"/><path d="M100.2 63v-3.2a3.8 3.8 0 0 1 7.6 0V63"/></g></svg><div class="pvWord"><b>Aeris</b><span>Private</span></div>';
  document.body.appendChild(intro);
  intro.addEventListener('animationend',event=>{if((event as AnimationEvent).animationName==='pvOut')intro.remove()});
  window.setTimeout(()=>intro.remove(),4600);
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
