import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Startup sequence, about 2.6 s, once per browser session.
 * The chevron draws, a drone circles it, airspace rings pulse out, the name lands,
 * then the whole lockup flies into the header logo. CSS only, nothing to download.
 */
export function LogoSplash(){
 const priv=__PRIVATE__;
 const [show,setShow]=useState(()=>{
  try{return (location.search.includes('intro')||!sessionStorage.getItem('aeris:splash'))&&!matchMedia('(prefers-reduced-motion: reduce)').matches}catch{return false}
 });
 const lockup=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  if(!show||!lockup.current)return;
  const target=document.querySelector('.brand img')?.getBoundingClientRect();
  const from=lockup.current.querySelector('svg')?.getBoundingClientRect();
  if(!target||!from)return;
  const scale=target.width/from.width,dx=target.left+target.width/2-(from.left+from.width/2),dy=target.top+target.height/2-(from.top+from.height/2);
  lockup.current.style.setProperty('--fx',`${dx}px`);lockup.current.style.setProperty('--fy',`${dy}px`);lockup.current.style.setProperty('--fs',String(scale));
 },[show]);
 useEffect(()=>{
  if(!show)return;
  try{sessionStorage.setItem('aeris:splash','1')}catch{}
  const timer=window.setTimeout(()=>setShow(false),2900);
  return()=>window.clearTimeout(timer);
 },[show]);
 if(!show)return null;
 return <div className={priv?"logoSplash priv":"logoSplash"} aria-hidden="true">
  <div className="splashAura"/>
  <div className="splashLockup" ref={lockup}>
   <svg viewBox="0 0 128 128">
    <defs>
     <linearGradient id="spbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#22262f"/><stop offset="1" stopColor="#0a0b0e"/></linearGradient>
     <linearGradient id="spa" x1="0" y1="0" x2="0" y2="1">{priv?<><stop offset="0" stopColor="#fff4dc"/><stop offset=".55" stopColor="#ffb84d"/><stop offset="1" stopColor="#ff6a7c"/></>:<><stop offset="0" stopColor="#ffffff"/><stop offset="1" stopColor="#6cb4ff"/></>}</linearGradient>
     <radialGradient id="spglow" cx="50%" cy="30%" r="60%"><stop offset="0" stopColor={priv?"#ff8a5c":"#3b82f6"} stopOpacity=".6"/><stop offset="1" stopColor={priv?"#9b7bff":"#3b82f6"} stopOpacity="0"/></radialGradient>
     <linearGradient id="spo" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#ffb84d"/><stop offset=".5" stopColor="#ff6a7c"/><stop offset="1" stopColor="#9b7bff"/></linearGradient>
     <clipPath id="spfront"><rect x="0" y="70" width="128" height="40"/></clipPath>
    </defs>
    <rect className="sp-tile" width="128" height="128" rx="30" fill="url(#spbg)"/>
    <rect className="sp-glow" width="128" height="128" rx="30" fill="url(#spglow)"/>
    <ellipse className="sp-orbit" cx="64" cy="74" rx="44" ry="14" fill="none" stroke={priv?"url(#spo)":"#6cb4ff"} strokeOpacity=".5" strokeWidth="2.5" transform="rotate(-14 64 74)" pathLength="1"/>
    <path className="sp-a" d="M30 100 64 26 98 100" fill="none" stroke="url(#spa)" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" pathLength="1"/>
    <ellipse className="sp-orbit sp-front" cx="64" cy="74" rx="44" ry="14" fill="none" stroke={priv?"url(#spo)":"#6cb4ff"} strokeWidth="3" transform="rotate(-14 64 74)" clipPath="url(#spfront)" pathLength="1"/>
    <g className="sp-drone"><circle r="14" fill={priv?"#4fd1ff":"#6cb4ff"} fillOpacity=".25"/><circle r="6" fill={priv?"#4fd1ff":"#fff"}/></g>
   </svg>
   <div className="splashWord">{'Aeris'.split('').map((letter,index)=><span key={index} style={{animationDelay:`${1.55+index*0.07}s`}}>{letter}</span>)}</div>
  </div>
 </div>;
}
