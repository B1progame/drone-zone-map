import { homeCopy } from './uiCopy';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Bot, ChevronDown, ExternalLink, CloudSun, Heart, Home, Layers3, LocateFixed, Map, MapPin, Search, Settings, Share, ShieldAlert, Sparkles, X } from 'lucide-react';
import type { Page, Location, Weather, ZoneInfo } from './types';
import { sources, sourceFor, type Source } from './data/sources';
import { formatForecastTime, recentPlaces, rememberPlace, searchLocation, searchLocationSuggestions, type LocationSuggestion } from './services';
import { t } from './languages';
import { zoneDisclaimer, zoneText, zoneWeatherDetailCopy, zoneWeatherMetrics, zoneWeatherQuality } from './zoneTranslations';
import { countryRuleSet } from './countryRules';
import { heightLimit } from './heightLimits';
import {ZoneImportPanel} from './ZoneImportPanel';

export function Logo({compact=false}:{compact?:boolean}) { return <div className="brand" aria-label="Aeris"><img src={`${import.meta.env.BASE_URL}${__PRIVATE__?'aeris-private-logo.svg':'aeris-logo.svg'}`} alt="" width="28" height="28"/>{!compact&&<b>Aeris</b>}</div> }

export const Disclaimer=({language='en'}:{language?:string})=> <div className="disclaimer"><ShieldAlert size={15}/><span>{zoneDisclaimer(language)}</span></div>;
const pageMeta: {id:Page; icon:typeof Home}[]=[{id:'home',icon:Home},{id:'map',icon:Map},{id:'weather',icon:CloudSun},{id:'ai',icon:Bot},{id:'saved',icon:Heart}];
export function Nav({page,setPage,language='en',showAi=false}:{page:Page;setPage:(p:Page)=>void;language?:string;showAi?:boolean}) {
  const visiblePageMeta=showAi?pageMeta:pageMeta.filter(item=>item.id!=='ai');
  const dockRef=useRef<HTMLElement>(null),sliderRef=useRef<HTMLElement>(null),buttonRefs=useRef<(HTMLButtonElement|null)[]>([]);
  const previousIndex=useRef(visiblePageMeta.findIndex(item=>item.id===page)),selectorAnimation=useRef<Animation|null>(null);
  useLayoutEffect(()=>{
    const dock=dockRef.current;
    if(!dock)return;
    const index=visiblePageMeta.findIndex(item=>item.id===page),button=buttonRefs.current[index],slider=sliderRef.current;
    const position=()=>{
      if(!button)return;
      dock.style.setProperty('--slider-x',`${button.offsetLeft}px`);
      dock.style.setProperty('--slider-width',`${button.offsetWidth}px`);
    };
    position();
    const distance=Math.abs(index-previousIndex.current);
     const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches||dock.closest('.app')?.classList.contains('reducedMotion');
     if(slider&&distance>0&&!reducedMotion){
      const direction=index>previousIndex.current?1:-1;
      const horizontalStretch=1+Math.min(distance,4)*.13;
       const duration=320+Math.min(distance,4)*32;
      dock.style.setProperty('--selector-duration',`${duration}ms`);
      dock.style.setProperty('--liquid-dir',String(direction));
      selectorAnimation.current?.cancel();
      selectorAnimation.current=slider.animate([
         {scale:'1 1',borderRadius:'19px',filter:'blur(0)',offset:0},
         {scale:`${horizontalStretch} .88`,borderRadius:direction>0?'15px 27px 27px 15px':'27px 15px 15px 27px',filter:'blur(.35px)',offset:.3},
         {scale:'1.04 1.06',borderRadius:direction>0?'25px 17px 17px 25px':'17px 25px 25px 17px',filter:'blur(0)',offset:.68},
         {scale:'1 1',borderRadius:'18px',offset:1}
       ],{duration,easing:'cubic-bezier(.2,.82,.22,1)',fill:'none'});
    }
    previousIndex.current=index;
    const observer=new ResizeObserver(position);
    observer.observe(dock);
    buttonRefs.current.forEach(button=>button&&observer.observe(button));
    return()=>observer.disconnect();
  },[page,showAi]);
  return <nav ref={dockRef} className="dock" aria-label="Main navigation"><i ref={sliderRef} className="dockSlider" aria-hidden="true"/>{visiblePageMeta.map((x,index)=>{const I=x.icon,label=t(language,x.id);return <button ref={node=>{buttonRefs.current[index]=node}} className={page===x.id?'active':''} onClick={()=>setPage(x.id)} aria-label={label} aria-current={page===x.id?'page':undefined} key={x.id}><span className="navIcon"><I size={19}/></span><span className="navLabel" style={label.length>9?{fontSize:label.length>10?8.5:10}:undefined}>{label}</span></button>})}</nav>
}
export function SearchBox({onLocation,hero=false,language='en',compact=false}:{onLocation:(l:Location)=>void;hero?:boolean;language?:string;compact?:boolean}) {
  const [value,setValue]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[open,setOpen]=useState(false),[closing,setClosing]=useState(false),[suggestions,setSuggestions]=useState<LocationSuggestion[]>([]),[suggestionsOpen,setSuggestionsOpen]=useState(false),[activeSuggestion,setActiveSuggestion]=useState(0),[suggesting,setSuggesting]=useState(false);
  const inputRef=useRef<HTMLInputElement>(null),chosenValueRef=useRef(''),closeTimerRef=useRef<number|undefined>(undefined);
  const closeSearch=()=>{
    if(!open||closing)return;
    if(closeTimerRef.current!==undefined)window.clearTimeout(closeTimerRef.current);
    setClosing(true);
    const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches||document.querySelector('.app.reducedMotion')!==null;
    closeTimerRef.current=window.setTimeout(()=>{setOpen(false);setClosing(false);closeTimerRef.current=undefined},reducedMotion?1:180);
  };
  useEffect(()=>()=>{if(closeTimerRef.current!==undefined)window.clearTimeout(closeTimerRef.current)},[]);
  useEffect(()=>{if(open)window.setTimeout(()=>inputRef.current?.focus(),30)},[open]);
  useEffect(()=>{
    const query=value.trim();if(query.length<2||query===chosenValueRef.current){setSuggestions([]);setSuggestionsOpen(false);setSuggesting(false);return}
    const controller=new AbortController(),timer=window.setTimeout(()=>{
      setSuggesting(true);
      void searchLocationSuggestions(query,language,controller.signal).then(results=>{setSuggestions(results);setActiveSuggestion(0);setSuggestionsOpen(results.length>0)}).catch(reason=>{if(reason?.name!=='AbortError')setSuggestions([])}).finally(()=>setSuggesting(false));
    },220);
    return()=>{window.clearTimeout(timer);controller.abort()};
  },[value,language]);
  const chooseSuggestion=(location:LocationSuggestion)=>{rememberPlace(location);chosenValueRef.current=location.name;setValue(location.name);setSuggestions([]);setSuggestionsOpen(false);setError('');onLocation(location);closeSearch()};
  const submit=async()=>{
    if(!value.trim())return inputRef.current?.focus();
    setBusy(true);setError('');
    try{
      const location=await searchLocation(value,language);
      if(location){rememberPlace({...location,primary:location.name,secondary:''});onLocation(location);setSuggestionsOpen(false);closeSearch()}
      else setError(t(language,'noPlace'));
    }catch{setError(t(language,'searchError'))}
    finally{setBusy(false)}
  };
  const locate=()=>navigator.geolocation?.getCurrentPosition(position=>{onLocation({lat:position.coords.latitude,lng:position.coords.longitude,name:'My location'});closeSearch()},()=>setError('Location permission was not granted.'),{enableHighAccuracy:true,timeout:10000});
  const search=<div className={`searchWrap${hero?' heroSearch':''}${suggestionsOpen?' suggestionsOpen':''}`}>
    <Search size={19}/>
    <input ref={inputRef} value={value} onChange={e=>{chosenValueRef.current='';setValue(e.target.value);setError('');setSuggestionsOpen(true)}} onFocus={()=>{if(!value.trim()){const recent=recentPlaces();if(recent.length){setSuggestions(recent);setActiveSuggestion(0);setSuggestionsOpen(true)}}else if(suggestions.length)setSuggestionsOpen(true)}} onBlur={()=>window.setTimeout(()=>setSuggestionsOpen(false),100)} onKeyDown={e=>{
      if(e.key==='ArrowDown'&&suggestionsOpen){e.preventDefault();setActiveSuggestion(index=>Math.min(suggestions.length-1,index+1))}
      else if(e.key==='ArrowUp'&&suggestionsOpen){e.preventDefault();setActiveSuggestion(index=>Math.max(0,index-1))}
      else if(e.key==='Enter'){e.preventDefault();if(suggestionsOpen&&suggestions[activeSuggestion])chooseSuggestion(suggestions[activeSuggestion]);else void submit()}
      else if(e.key==='Escape'){setSuggestionsOpen(false);if(compact)closeSearch()}
    }} placeholder={t(language,'search')} aria-label={t(language,'search')} role="combobox" aria-autocomplete="list" aria-expanded={suggestionsOpen} aria-controls="location-suggestions" aria-activedescendant={suggestionsOpen?`location-suggestion-${activeSuggestion}`:undefined}/>
    <button className="searchSubmit" onClick={()=>void submit()} disabled={busy} aria-label={busy?t(language,'finding'):t(language,'check')}><Search className="searchSubmitIcon"/><span>{busy?t(language,'finding'):t(language,'check')}</span></button>
    <button className="searchLocate" onClick={locate} aria-label={t(language,'locate')} title={t(language,'locate')}><LocateFixed/></button>
    {compact&&<button className="compactSearchClose" onClick={closeSearch} aria-label={t(language,'close')}><X/></button>}
    {suggestionsOpen&&<div className="searchSuggestions" id="location-suggestions" role="listbox" aria-label="Place suggestions">{suggestions.map((suggestion,index)=><button id={`location-suggestion-${index}`} role="option" aria-selected={index===activeSuggestion} className={index===activeSuggestion?'active':''} key={`${suggestion.lat},${suggestion.lng}`} onMouseDown={event=>event.preventDefault()} onMouseEnter={()=>setActiveSuggestion(index)} onClick={()=>chooseSuggestion(suggestion)}><MapPin/><span><b>{suggestion.primary}</b><small>{suggestion.secondary}</small></span><i>{suggestion.lat.toFixed(2)}, {suggestion.lng.toFixed(2)}</i></button>)}</div>}
    {suggesting&&value.trim().length>=2&&!suggestionsOpen&&<div className="searchSuggesting" role="status">Finding places…</div>}
    {error&&<small>{error}</small>}
  </div>;
  if(!compact)return search;
  return <div className={`responsiveSearch${open?' open':''}${closing?' closing':''}`}>
    <button className="compactSearchTrigger liquid" onClick={()=>{if(open)closeSearch();else{if(closeTimerRef.current!==undefined)window.clearTimeout(closeTimerRef.current);setClosing(false);setOpen(true)}}} aria-label={t(language,'search')} aria-expanded={open&&!closing}><Search/></button>
    <div className="compactSearchPopover">{search}</div>
  </div>;
}
export function ResultCard({location,weather,weatherError='',zoneInfo,onSave,isSaved=false,onClose,language='en'}:{isSaved?:boolean;location:Location;weather?:Weather;weatherError?:string;zoneInfo?:ZoneInfo;onSave:()=>void;onClose:()=>void;language?:string}) {
 const [mobileExpanded,setMobileExpanded]=useState(false);
 useEffect(()=>setMobileExpanded(false),[location.lat,location.lng]);
 const loaded=zoneInfo?.status==='loaded';
 const weatherLabels=zoneWeatherDetailCopy(language),currentHour=weather?.hourly[0],countryRules=countryRuleSet(zoneInfo?.countryCode,language);
 const number=(value:number,digits=0)=>new Intl.NumberFormat(language,{maximumFractionDigits:digits,minimumFractionDigits:digits}).format(value);
 const direction=(degrees?:number|null)=>typeof degrees==='number'&&Number.isFinite(degrees)?['N','NE','E','SE','S','SW','W','NW'][Math.round(((degrees%360)+360)%360/45)%8]:null;
 const forecastTime=currentHour?formatForecastTime(currentHour.time,weather!.timezone,language):'';
 const checkedTime=zoneInfo?.checkedAt?new Intl.DateTimeFormat(language,{dateStyle:'medium',timeStyle:'short'}).format(new Date(zoneInfo.checkedAt)):'';
 const status=!zoneInfo?t(language,'checking'):loaded&&zoneInfo.countryCode==='CA'?`${zoneInfo.zones.length} airport / park records · ${zoneInfo.sourceName}`:loaded?zoneText(language,'intersects',{count:zoneInfo.zones.length,zones:zoneText(language,zoneInfo.zones.length===1?'zone':'zones'),source:zoneInfo.sourceName}):zoneInfo.status==='none'?zoneText(language,'none',{source:zoneInfo.sourceName}):zoneInfo.status==='unsupported'?zoneText(language,'handoff',{country:zoneInfo.countryName}):zoneText(language,'unavailable',{country:zoneInfo.countryName});
 return <aside className={`resultCard liquid${mobileExpanded?' mobileExpanded':''}`}>
  <div className="resultCardHeader">
   <button className="sheetHandle" type="button" onClick={()=>setMobileExpanded(value=>!value)} aria-expanded={mobileExpanded} aria-label={mobileExpanded?'Collapse location details':'Expand location details'}><span/>{mobileExpanded?'Hide details':'Location details'}<ChevronDown size={15}/></button>
   <button className="resultClose" onClick={onClose} aria-label={t(language,'close')} title={t(language,'close')}><X/></button>
  </div>
  <div className="eyebrow">{t(language,'result')}</div><h2>{location.name}</h2>
  <div className={'status '+(loaded?'caution':'unknown')}><span/>{status}</div>
  {zoneInfo?.zones.length?<div className="zoneResults">{zoneInfo.zones.map((zone,index)=><details key={zone.id} open={index===0}><summary><div><b>{zone.name}</b><span>{zone.type}</span></div><i aria-hidden="true"><ChevronDown size={14}/></i></summary><div className="zoneBody">{zone.explanation&&<p><b>{language==='de'?'Warum dieses Gebiet existiert':'Why this zone exists'}:</b> {zone.explanation}</p>}{zone.message&&<p>{niceMessage(zone.message)}</p>}{zone.pilotAction&&<p><b>{zoneText(language,'pilot')}:</b> {zone.pilotAction}</p>}<dl>{zone.originalName&&zone.originalName!==zone.name&&<><dt>{zoneText(language,'originalName')}</dt><dd>{zone.originalName}</dd></>}{zone.originalMessage&&zone.originalMessage!==zone.message&&<><dt>{zoneText(language,'originalText')}</dt><dd>{zone.originalMessage}</dd></>}{zone.officialLayerName&&<><dt>{zoneText(language,'layer')}</dt><dd>{zone.officialLayerName}</dd></>}{zone.lower&&<><dt>{zoneText(language,'lower')}</dt><dd>{niceLimit(zone.lower)}</dd></>}{zone.upper&&<><dt>{zoneText(language,'upper')}</dt><dd>{niceLimit(zone.upper)}</dd></>}{zone.legalReference&&<><dt>{zoneText(language,'legal')}</dt><dd>{zone.legalReference}</dd></>}{zone.authority&&<><dt>{zoneText(language,'authority')}</dt><dd>{zone.authority}</dd></>}{zone.contact&&<><dt>{zoneText(language,'contact')}</dt><dd>{niceContact(zone.contact)}</dd></>}{zone.activation&&<><dt>Published activation</dt><dd>{zone.activation}</dd></>}{zone.validFrom&&<><dt>Valid from</dt><dd>{niceDate(zone.validFrom,language)}</dd></>}{zone.validUntil&&<><dt>Valid until</dt><dd>{niceDate(zone.validUntil,language)}</dd></>}{zone.updated&&<><dt>{zoneText(language,'updated')}</dt><dd>{niceDate(zone.updated,language)}</dd></>}{zone.sourceUrl&&<><dt>{zoneText(language,'source')}</dt><dd><a href={zone.sourceUrl} target="_blank" rel="noreferrer">{zone.source}<ExternalLink size={11} className="extIcon" aria-hidden="true"/></a></dd></>}</dl></div></details>)}</div>:zoneInfo&&<p>{zoneInfo.status==='none'?`${zoneText(language,'none',{source:zoneInfo.sourceName})} ${zoneText(language,'caveat')}`:zoneInfo.warning}</p>}
  {zoneInfo?.warning&&(zoneInfo.zones.length>0||zoneInfo.status==='none')&&<p className="zoneCoverageNote">{zoneInfo.warning}</p>}
  {zoneInfo?.zones.length?<p className="zoneCaveat">{zoneText(language,'caveat')}</p>:null}
  <section className="resultDataSection" aria-label={weatherLabels.weather}>
   <div className="resultSectionHeading"><CloudSun size={16}/><span>{weatherLabels.weather}</span></div>
   {weather?<>
    <div className="weatherline"><div><b>{weather.score}/100 · {zoneWeatherQuality(language,weather.score)}</b><span>{zoneWeatherMetrics(language,weather.wind,weather.rainProbability)}</span></div><span className="weatherSourceBadge">{weather.stale||weather.offlineSnapshot?'SAVED':'LIVE'}</span></div>
    <div className="resultMetricGrid">
     <div><span>{weatherLabels.temperature}</span><b>{number(weather.temperature)}°C</b></div>
     <div><span>{weatherLabels.wind}</span><b>{number(weather.wind)} km/h{direction(currentHour?.windDirection)?` · ${direction(currentHour?.windDirection)}`:''}</b></div>
     <div><span>{weatherLabels.gusts}</span><b>{number(weather.gusts)} km/h</b></div>
     <div><span>{weatherLabels.rain}</span><b>{number(weather.rain,1)} mm · {number(weather.rainProbability)}%</b></div>
     <div><span>{weatherLabels.clouds}</span><b>{number(weather.cloud)}%</b></div>
     <div><span>{weatherLabels.visibility}</span><b>{number(weather.visibility/1000,1)} km</b></div>
    </div>
    <div className="resultDataFoot"><span>{weatherLabels.forecast}: {forecastTime}</span><a href="https://open-meteo.com/" target="_blank" rel="noreferrer">{weatherLabels.source}<ExternalLink size={11} className="extIcon" aria-hidden="true"/></a></div>
    {(weather.stale||weather.offlineSnapshot)&&<p className="resultDataNote">{weather.offlineSnapshot?'Showing the forecast saved with this offline area.':'Showing a saved forecast because the live service is unavailable.'}</p>}
   </>:<div className="resultDataState" role="status">{weatherError||weatherLabels.loading}</div>}
  </section>
  <section className="resultDataSection locationDataSection" aria-label={weatherLabels.location}>
   <div className="resultSectionHeading"><MapPin size={15}/><span>{weatherLabels.location}</span></div>
   <dl className="resultGeneralDetails"><dt>{weatherLabels.coordinates}</dt><dd>{location.lat.toFixed(5)}, {location.lng.toFixed(5)}</dd>{zoneInfo?.countryName&&<><dt>{weatherLabels.country}</dt><dd>{zoneInfo.countryName}</dd></>}{checkedTime&&<><dt>{weatherLabels.checked}</dt><dd>{checkedTime}</dd></>}</dl>
  </section>
  {!countryRules&&heightLimit(zoneInfo?.countryCode)&&(()=>{const h=heightLimit(zoneInfo?.countryCode)!;return <section className="resultDataSection countryRulesSection" aria-label="Height limit">
   <div className="resultSectionHeading"><ShieldAlert size={15}/><span>Height limit</span></div>
   <dl className="countryRulesList"><dt>Maximum height</dt><dd><b>{h.m} m</b><small>Above ground, general rule for light drones.</small></dd>{h.k&&<><dt>Airports</dt><dd><b>{h.k} km</b><small>Keep this distance from airports unless authorised. Shown as a ring on the map for larger airports.</small></dd></>}{h.a&&<><dt>Airport rule</dt><dd><small>{h.a}</small></dd></>}</dl>
   <div className="countryRulesLinks"><a href={h.u} target="_blank" rel="noreferrer">{h.s}<ExternalLink size={11} className="extIcon" aria-hidden="true"/></a></div>
  </section>})()}
  {countryRules&&<section className="resultDataSection countryRulesSection" aria-label={countryRules.heading}>
   <div className="resultSectionHeading"><ShieldAlert size={15}/><span>{countryRules.heading}</span></div>
   <small className="countryRulesScope">{countryRules.scope}</small>
   <dl className="countryRulesList">{countryRules.rules.map(rule=><Fragment key={rule.label}><dt>{rule.label}</dt><dd><b>{rule.value}</b>{rule.detail&&<small>{rule.detail}</small>}</dd></Fragment>)}</dl>
   <p className="countryRulesCaveat">{countryRules.caveat}</p>
   <div className="countryRulesLinks">{countryRules.links.map(link=><a key={link.url} href={link.url} target="_blank" rel="noreferrer">{link.label}<ExternalLink size={11} className="extIcon" aria-hidden="true"/></a>)}</div>
  </section>}
  <div className="cardActions"><button onClick={onSave} aria-pressed={isSaved} className={isSaved?'isSaved savePulse':''} key={String(isSaved)}><Heart size={16} fill={isSaved?'currentColor':'none'}/> {isSaved?homeCopy(language).saved:zoneText(language,'save')}</button>{zoneInfo?.sourceUrl&&zoneInfo.sourceUrl!=='#'&&<a href={zoneInfo.sourceUrl} target="_blank" rel="noreferrer">{t(language,'official')}<ExternalLink size={11} className="extIcon" aria-hidden="true"/></a>}</div><Disclaimer language={language}/>
 </aside>;
}

export function SourcePanel(){const [registry,setRegistry]=useState<Source[]>(sources),[query,setQuery]=useState(''),[expanded,setExpanded]=useState(false);useEffect(()=>{fetch(`${import.meta.env.BASE_URL}data/sources/countries.json`).then(r=>r.ok?r.json():[]).then((rows:unknown[])=>setRegistry(rows.map((row:any)=>({code:row.countryCode,country:row.countryName,name:row.sourceName,status:row.status==='official_link_only'?'Official link':'Live zones',url:row.officialMapUrl,detail:row.warnings?.[0]})))).catch(()=>{})},[]);const shown=useMemo(()=>[...registry].sort((a,b)=>a.country.localeCompare(b.country)).filter(s=>(s.country+s.name).toLowerCase().includes(query.toLowerCase())),[registry,query]);const visible=expanded?shown:shown.slice(0,6);return <section className="sources liquid"><div className="sourceHead"><div><div className="eyebrow">Official directory, {registry.length} countries</div><h2>Know what is actually loaded.</h2></div><Layers3/></div><ZoneImportPanel/><div className="sourceSearch"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a country or authority"/></div><div className="sourceGrid">{visible.map(s=><article key={s.code}><div className="countryCode">{s.code}</div><div><b>{s.country}</b><span className="sourceStatus">{s.status}</span><p>{s.name}</p><a href={s.url} target="_blank" rel="noreferrer">Open official source<ExternalLink size={11} className="extIcon" aria-hidden="true"/></a></div></article>)}</div>{shown.length>6&&<button className="wideButton" onClick={()=>setExpanded(!expanded)}>{expanded?'Show fewer sources':`Explore all ${shown.length} sources`}</button>}</section>}
export function IosInstallPrompt(){
 const [open,setOpen]=useState(false);
 useEffect(()=>{
  const nav=navigator as Navigator&{standalone?:boolean};
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const standalone=Boolean(nav.standalone)||window.matchMedia('(display-mode: standalone)').matches;
  setOpen(ios&&!standalone&&!localStorage.getItem('aeris-ios-install-dismissed'));
 },[]);
 if(!open)return null;
 const dismiss=()=>{localStorage.setItem('aeris-ios-install-dismissed','1');setOpen(false)};
 return <aside className="iosInstall liquid" role="status" aria-label="Add Aeris to your Home Screen"><button className="icon" onClick={dismiss} aria-label="Close Add to Home Screen instructions"><X size={16}/></button><Share size={20}/><div><b>Add Aeris to Home Screen</b><p>In Safari, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>. Aeris will use its own icon and open like an app.</p></div></aside>
}
const niceDate=(value:string,language:string)=>{if(!/^\d{4}-\d{2}-\d{2}/.test(value))return value;const d=new Date(value);if(Number.isNaN(d.getTime()))return value;const hasTime=/T\d{2}:\d{2}/.test(value)&&!/T00:00:00(\.0+)?(Z|\+00:00)?$/.test(value);try{return new Intl.DateTimeFormat(language,hasTime?{dateStyle:'medium',timeStyle:'short'}:{dateStyle:'medium',timeZone:'UTC'}).format(d)}catch{return value}};
const niceMessage=(text:string)=>text.replace(/([.!?])\s+·\s+/g,'$1 ').replace(/([A-Z]{2,}(?:_[A-Z]+)+)\s*·\s*/g,(_,code:string)=>{const w=code.toLowerCase().split('_').join(' ');return w.charAt(0).toUpperCase()+w.slice(1)+': '}).replace(/([A-Z]{2,}(?:_[A-Z]+)+)/g,(code:string)=>code.toLowerCase().split('_').join(' '));
const niceLimit=(text:string)=>/^\s*9{4,}/.test(text)?`No published ceiling (${text.trim()})`:text;
const niceContact=(text:string)=>{const parts=text.split(' · ').map(x=>x.trim()).filter(Boolean);return parts.filter((p,i)=>!parts.some((q,j)=>j!==i&&q.length>p.length&&q.toLowerCase().startsWith(p.toLowerCase()))).join(' · ')};
export function Header({setSettings}:{setSettings:()=>void}) {return <header><Logo/><button className="icon liquid" onClick={setSettings} aria-label="Settings"><Settings size={19}/></button></header>}
