import {ZoneImportPanel} from './ZoneImportPanel';
import {ZONES_CHANGED} from './localZones';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Bot, Camera, Check, CircleDot, Cloud, CloudLightning, CloudRain, CloudSun, Compass, Database, Download, Eye, ExternalLink, Heart, Layers3, Map as MapIcon, Navigation, Pencil, RefreshCw, Route, Send, ShieldCheck, Snowflake, Sparkles, Star, Trash2, WifiOff, Wind, X } from 'lucide-react';
import type { AppSettings, Location, Page, SavedPlace, SavedRoute, Weather, WeatherHour, ZoneInfo } from './types';
import { formatForecastTime, getWeather, quality, weatherCodeKind } from './services';
import { getOfficialZoneInfo, getImportedZoneInfo } from './zoneInfo';
import { deleteAllOfflinePacks, deleteOfflinePack, downloadGeoJson, formatBytes, getOfflineContext, getOfflinePacks, isOfflinePackStale, isOfflineTestMode, refreshOfflinePack, setOfflineTestMode, verifyOfflinePack, type OfflineDownloadProgress, type OfflinePack } from './offline';
import { OfflineDownloadPanel } from './OfflineDownloadPanel';
import { Disclaimer, Header, IosInstallPrompt, Nav, ResultCard, SearchBox, SourcePanel } from './components';
import type { GeoJsonExportProgress, MapCanvasHandle } from './MapCanvas';
import { normalizeLanguage, SUPPORTED_LANGUAGES } from './languages';
import { FlightPlanner, flightDistance, type FlightPoint } from './FlightPlanner';
import { answerFlightQuestion } from './localAssistant';
import { askOpenRouter, OPENROUTER_MODEL, validateOpenRouterKey } from './openRouter';
import { mapCopy, offlineStatusCopy, screenCopy } from './screenCopy';
import { LogoSplash } from './LogoSplash';
import { Easter } from './Easter';
import { Credits } from './Credits';
import { libCopy } from './libCopy';
import { closingSentence, COVERAGE, coverageLabel, homeCopy } from './uiCopy';

const MapCanvas = lazy(async () => {
 const module=await import('./MapCanvas');
 try{sessionStorage.removeItem('aeris:stale-chunk-retry')}catch{}
 return {default:module.MapCanvas};
});

function inlineMarkdown(text:string){
 const parts:ReactNode[]=[];
 const pattern=/(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s<]+)/g;
 let cursor=0,index=0;
 for(const match of text.matchAll(pattern)){
  if(match.index!>cursor)parts.push(text.slice(cursor,match.index));
  const token=match[0];
  if(token.startsWith('**'))parts.push(<strong key={index++}>{token.slice(2,-2)}</strong>);
  else{
   const markdownLink=token.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
   const rawUrl=markdownLink?.[2]??token;
   let url:string|undefined;
   try{const parsed=new URL(rawUrl);if(parsed.protocol==='https:'||parsed.protocol==='http:')url=parsed.toString()}catch{}
   parts.push(url?<a key={index++} href={url} target="_blank" rel="noreferrer noopener">{markdownLink?.[1]??rawUrl}</a>:token);
  }
  cursor=match.index!+token.length;
 }
 if(cursor<text.length)parts.push(text.slice(cursor));
 return parts;
}

function MarkdownAnswer({text}:{text:string}){
 const nodes:ReactNode[]=[];
 let paragraph:string[]=[],items:string[]=[];
 const flushParagraph=()=>{if(paragraph.length){const value=paragraph.join(' ');nodes.push(<p key={`p-${nodes.length}`}>{inlineMarkdown(value)}</p>);paragraph=[]}};
 const flushItems=()=>{if(items.length){nodes.push(<ul key={`l-${nodes.length}`}>{items.map((item,index)=><li key={index}>{inlineMarkdown(item)}</li>)}</ul>);items=[]}};
 for(const raw of text.replace(/\r/g,'').split('\n')){
  const line=raw.trim();
  if(!line){flushParagraph();flushItems();continue}
  const heading=line.match(/^#{1,4}\s+(.+)$/);
  const bullet=line.match(/^[-*]\s+(.+)$/);
  if(heading){flushParagraph();flushItems();nodes.push(<h4 key={`h-${nodes.length}`}>{inlineMarkdown(heading[1])}</h4>)}
  else if(bullet){flushParagraph();items.push(bullet[1])}
  else{flushItems();paragraph.push(line)}
 }
 flushParagraph();flushItems();
 return <div className="markdownAnswer">{nodes}</div>;
}

export default function App(){
 const [page,setPage]=useState<Page>('home'),[location,setLocation]=useState<Location>(),[weather,setWeather]=useState<Weather>(),[zoneInfo,setZoneInfo]=useState<ZoneInfo>(),[weatherError,setWeatherError]=useState(''),[saved,setSaved]=useState<SavedPlace[]>(()=>JSON.parse(localStorage.getItem('dzm-saved')||'[]')),[settingsOpen,setSettingsOpen]=useState(false);
 const [pageDirection,setPageDirection]=useState<'forward'|'backward'>('forward'),pageRef=useRef<Page>('home');
 const navigatePage=(next:Page)=>{const order:Page[]=['home','map','weather','ai','saved'],current=pageRef.current;if(current===next)return;setPageDirection(order.indexOf(next)>=order.indexOf(current)?'forward':'backward');pageRef.current=next;setPage(next)};
 const [savedRoutes,setSavedRoutes]=useState<SavedRoute[]>(()=>{try{return JSON.parse(localStorage.getItem('aeris-saved-routes')||'[]')}catch{return[]}});
 const [appSettings,setAppSettings]=useState<AppSettings>(()=>{try{const stored=JSON.parse(localStorage.getItem('aeris-settings')||'{}');return{renderDetail:'balanced',glassOpacity:.72,reducedMotion:false,terrain3d:false,showAi:false,limitZoneZoom:(window.matchMedia?.('(max-width: 680px), (pointer: coarse)').matches??false),...stored,language:stored.defaultLanguageVersion===2?normalizeLanguage(stored.language):'en'}}catch{return{renderDetail:'balanced',glassOpacity:.72,reducedMotion:false,terrain3d:false,showAi:false,limitZoneZoom:(window.matchMedia?.('(max-width: 680px), (pointer: coarse)').matches??false),language:'en'}}});
 const chooseRequest=useRef(0);
 const choose=(l:Location,navigate=true)=>{
 const request=++chooseRequest.current;setLocation(l);if(navigate)navigatePage('map');setWeather(undefined);setZoneInfo(undefined);setWeatherError('');
  const messages=mapCopy(appSettings.language);
  if(!navigator.onLine||isOfflineTestMode()){void Promise.all([getOfflineContext(l,appSettings.language),getImportedZoneInfo(l,appSettings.language).catch(()=>undefined)]).then(([context,imported])=>{if(request!==chooseRequest.current)return;if(imported)setZoneInfo(imported);if(context){setWeather(context.weather?{...context.weather,stale:true,offlineSnapshot:true,retrievedAt:context.weather.retrievedAt??Date.parse(context.pack.metadata.updatedAt)}:undefined);if(!imported)setZoneInfo(context.zoneInfo);setWeatherError(context.weather?'':offlineStatusCopy(appSettings.language).outsideWeather)}else setWeatherError(imported?messages.weatherUnavailable:offlineStatusCopy(appSettings.language).outsidePackages)});return}
  void getWeather(l).then(result=>{if(request===chooseRequest.current){setWeather(result);setWeatherError('')}}).catch(async(error:unknown)=>{if(request!==chooseRequest.current)return;const context=await getOfflineContext(l,appSettings.language);if(context?.weather){setWeather({...context.weather,stale:true,offlineSnapshot:true,retrievedAt:context.weather.retrievedAt??Date.parse(context.pack.metadata.updatedAt)});setWeatherError(messages.forecastSaved)}else setWeatherError(!navigator.onLine?offlineStatusCopy(appSettings.language).outsideWeather:error instanceof Error&&error.message.includes('rate-limiting')?messages.weatherRateLimited:messages.weatherUnavailable)});
  void getOfficialZoneInfo(l,appSettings.language).then(result=>{if(request===chooseRequest.current)setZoneInfo(result)}).catch(async()=>{if(request!==chooseRequest.current)return;const context=await getOfflineContext(l,appSettings.language);if(context?.zoneInfo)setZoneInfo(context.zoneInfo)});
 };


 useEffect(()=>{const refresh=()=>{if(location)choose(location,false)};window.addEventListener(ZONES_CHANGED,refresh);return()=>window.removeEventListener(ZONES_CHANGED,refresh)},[location,appSettings.language]);
 const persistSaved=(next:SavedPlace[])=>{setSaved(next);store('dzm-saved',next)};
 const near=(x:{lat:number;lng:number},l?:{lat:number;lng:number})=>!!l&&Math.abs(x.lat-l.lat)<=.00001&&Math.abs(x.lng-l.lng)<=.00001;
 const isSaved=!!location&&saved.some(x=>near(x,location));
 const save=()=>{if(!location)return;const existing=saved.find(x=>near(x,location));if(existing){persistSaved(saved.filter(x=>x.id!==existing.id));return}const place:SavedPlace={...location,id:newId(),savedAt:new Date().toISOString(),score:weather?.score,weather:weather?{score:weather.score,temperature:weather.temperature,wind:weather.wind,gusts:weather.gusts,rainProbability:weather.rainProbability}:undefined,airspace:zoneInfo?{countryCode:zoneInfo.countryCode,countryName:zoneInfo.countryName,sourceName:zoneInfo.sourceName,status:zoneInfo.status,zoneCount:zoneInfo.zones.length,zoneTypes:[...new Set(zoneInfo.zones.map(zone=>zone.type))].slice(0,6),sourceUrl:zoneInfo.sourceUrl}:undefined};persistSaved([place,...saved].slice(0,50))};
 const remove=(id:string)=>{const next=saved.filter(x=>x.id!==id);setSaved(next);store('dzm-saved',next)};
 const updateSaved=(id:string,changes:Partial<SavedPlace>)=>persistSaved(saved.map(place=>place.id===id?{...place,...changes}:place));
 const saveRoute=(route:SavedRoute)=>{const next=[route,...savedRoutes.filter(item=>item.id!==route.id)].slice(0,30);setSavedRoutes(next);store('aeris-saved-routes',next)};
 const removeRoute=(id:string)=>{const next=savedRoutes.filter(route=>route.id!==id);setSavedRoutes(next);store('aeris-saved-routes',next)};
 const openRoute=(route:SavedRoute)=>{localStorage.setItem('aeris-flight-plan',JSON.stringify(route.points));localStorage.setItem('aeris-flight-radius',String(route.radiusKm));choose(route.points[0])};
 const geo=()=>navigator.geolocation?.getCurrentPosition(p=>choose({lat:p.coords.latitude,lng:p.coords.longitude,name:'My location'}));
 const updateSettings=(next:AppSettings)=>{setAppSettings(next);localStorage.setItem('aeris-settings',JSON.stringify({...next,defaultLanguageVersion:2}))};
 useEffect(()=>{document.documentElement.lang=appSettings.language},[appSettings.language]);
 useEffect(()=>{if(!appSettings.showAi&&page==='ai')navigatePage('home')},[appSettings.showAi,page]);
 useEffect(()=>{
  if(!location)return;
  const request=++chooseRequest.current;
  const update=async()=>{
   if(!navigator.onLine||isOfflineTestMode()){const [context,imported]=await Promise.all([getOfflineContext(location,appSettings.language),getImportedZoneInfo(location,appSettings.language).catch(()=>undefined)]);if(request===chooseRequest.current)setZoneInfo(imported??context?.zoneInfo);return}
   const result=await getOfficialZoneInfo(location,appSettings.language);
   if(request===chooseRequest.current)setZoneInfo(result);
  };
  void update();
 },[appSettings.language]);
 useEffect(()=>{
  if(!location)return;
  const refresh=()=>choose(location,false);
  window.addEventListener('online',refresh);window.addEventListener('offline',refresh);window.addEventListener('aeris-offline-test-changed',refresh);
  return()=>{window.removeEventListener('online',refresh);window.removeEventListener('offline',refresh);window.removeEventListener('aeris-offline-test-changed',refresh)};
 },[location,appSettings.language]);
 useEffect(()=>{window.scrollTo(0,0)},[page]);
 useLayoutEffect(()=>{
  if(appSettings.reducedMotion||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const logo=document.querySelector<HTMLElement>('.app .brand.logoGlass');if(!logo)return;
  const tween=gsap.fromTo(logo,{x:pageDirection==='forward'?-8:8,autoAlpha:.72,scale:.97},{x:0,autoAlpha:1,scale:1,duration:.48,ease:'back.out(1.5)',clearProps:'transform,opacity,visibility'});
  return()=>{tween.kill();gsap.set(logo,{clearProps:'transform,opacity,visibility'})};
 },[page,pageDirection,appSettings.reducedMotion]);
 return <div className={`app page-${page} ${appSettings.reducedMotion?'reducedMotion':''}`} style={{'--glass-opacity':appSettings.glassOpacity,} as React.CSSProperties}><LogoSplash/><Easter page={page}/><div className="ambient a"/><div className="ambient b"/><Header setSettings={()=>setSettingsOpen(true)}/><PageTransition key={page} direction={pageDirection} reducedMotion={appSettings.reducedMotion}>{page==='home'&&<Home onChoose={choose} geo={geo} openMap={()=>navigatePage('map')} openWeather={()=>navigatePage('weather')} openAi={()=>navigatePage('ai')} showAi={appSettings.showAi} language={appSettings.language} reducedMotion={appSettings.reducedMotion}/>} {page==='map'&&<MapPage location={location} weather={weather} weatherError={weatherError} zoneInfo={zoneInfo} choose={choose} save={save} isSaved={isSaved} saveRoute={saveRoute} settings={appSettings}/>} {page==='weather'&&<WeatherPage location={location} weather={weather} error={weatherError} choose={choose} language={appSettings.language}/>} {page==='ai'&&appSettings.showAi&&<AiPage location={location} weather={weather} zoneInfo={zoneInfo} saved={saved.length}/>} {page==='saved'&&<SavedPage saved={saved} routes={savedRoutes} choose={choose} openRoute={openRoute} remove={remove} removeRoute={removeRoute} update={updateSaved} language={appSettings.language}/>}</PageTransition>{settingsOpen&&<Settings settings={appSettings} update={updateSettings} close={()=>setSettingsOpen(false)}/>}<Nav page={page} setPage={navigatePage} language={appSettings.language} showAi={appSettings.showAi}/><IosInstallPrompt/></div>
}

const store=(key:string,value:unknown)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}};
const newId=():string=>typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function'?crypto.randomUUID():`${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`;
function PageTransition({children,direction,reducedMotion}:{children:ReactNode;direction:'forward'|'backward';reducedMotion:boolean}){
 return <div className={`pageTransition${reducedMotion?'':` slide-${direction}`}`}>{children}</div>;
}

function useReveal(ref:React.RefObject<HTMLElement|null>){
 useEffect(()=>{
  const root=ref.current;if(!root)return;
  const targets=[...root.querySelectorAll<HTMLElement>('[data-r]')];
  if(!('IntersectionObserver'in window)||matchMedia('(prefers-reduced-motion: reduce)').matches){targets.forEach(el=>el.classList.add('in'));return}
  root.classList.add('hxReady');
  const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('in');observer.unobserve(entry.target)}}),{rootMargin:'0px 0px -8% 0px',threshold:.08});
  targets.forEach(el=>observer.observe(el));
  return()=>observer.disconnect();
 },[ref]);
}

function Shot({name,alt,priority=false}:{name:string;alt:string;priority?:boolean}){
 const base=`${import.meta.env.BASE_URL}media/${name}`;
 return <picture>
  <source type="image/webp" srcSet={`${base}-800.webp 800w, ${base}-1600.webp 1600w`} sizes="(min-width: 960px) 1100px, 100vw"/>
  <img src={`${base}-1600.jpg`} alt={alt} width="1600" height="1000" loading={priority?'eager':'lazy'} decoding="async" fetchPriority={priority?'high':'auto'} onError={event=>{event.currentTarget.closest('figure')?.classList.add('noShot')}}/>
 </picture>;
}

function Home({onChoose,openMap,openWeather,openAi,showAi,language}:{onChoose:(l:Location)=>void;geo?:()=>void;openMap:()=>void;openWeather:()=>void;openAi:()=>void;showAi:boolean;language:string;reducedMotion?:boolean}){
 const c=homeCopy(language),rootRef=useRef<HTMLElement>(null),labels=coverageLabel(language);
 useReveal(rootRef);
 const features:[string,string,string,string,()=>void][]=[
  [c.airTitle,c.airBody,'shot-airspace',c.airTitle,openMap],
  [c.wxTitle,c.wxBody,'shot-weather',c.wxTitle,openWeather],
  [c.rtTitle,c.rtBody,'shot-route',c.rtTitle,openMap],
  [c.offTitle,c.offBody,'shot-offline',c.offTitle,openMap]
 ];
 return <main ref={rootRef} className="hx">
  <section className="hxHero">
   <div className="hxWrap hxHeroText">
    <h1>{c.h1}</h1>
    <p className="hxSub">{c.sub}</p>
    <div className="hxSearch"><SearchBox onLocation={onChoose} hero language={language}/></div>
    <div className="hxActions"><button className="hxButton" onClick={openMap}>{c.cta}</button></div>
   </div>
   <figure className="hxShot hxShotHero"><Shot name="shot-hero" alt="" priority/></figure>
  </section>
  <section className="hxWrap hxFeatures" aria-label="Aeris">
   {features.map(([title,body,shot,alt,action],index)=><article key={title} className={`hxPanel p${index}`} data-r>
    <div><h2>{title}</h2><p>{body}</p></div>
    <button className="hxShotBtn" onClick={action} aria-label={`${c.cta}: ${title}`}><figure className="hxShot"><Shot name={shot} alt={alt}/></figure></button>
   </article>)}
  </section>
  <section className="hxWrap hxCoverage" data-r>
   <h2>{c.covTitle}</h2>
   <dl>{[COVERAGE.a,COVERAGE.b,COVERAGE.c].map((value,index)=>[value,index] as const).filter(([value,index])=>index<2||value>0).map(([value,index])=><div key={index}><dd>{value}</dd><dt>{labels[index]}</dt></div>)}</dl>
   <p>{closingSentence(c.covBody)}</p>
  </section>
  <section className="hxWrap hxPrivacy" data-r>
   <h2>{c.privTitle}</h2><p>{c.privBody}</p>
  </section>
  <section className="hxWrap hxEnd" data-r>
   <h2>{c.endTitle}</h2>
   <button className="hxButton" onClick={openMap}>{c.cta}</button>
   <Disclaimer language={language}/>
  </section>
  <footer className="hxWrap hxFoot">
   <a href="https://github.com/B1progame/drone-zone-map" target="_blank" rel="noreferrer">{c.src}</a>
   <a href="https://github.com/B1progame/drone-zone-map/blob/main/LICENSE" target="_blank" rel="noreferrer">{c.lic}</a>
   <span>Map imagery © Esri, Maxar, Earthstar Geographics. Weather by Open-Meteo.</span>
  </footer>
  <div className="hxWrap"><Credits/></div>
 </main>}

function MapPage({location,weather,weatherError,zoneInfo,choose,save,isSaved,saveRoute,settings}:{isSaved:boolean;location?:Location;weather?:Weather;weatherError:string;zoneInfo?:ZoneInfo;choose:(l:Location)=>void;save:()=>void;saveRoute:(route:SavedRoute)=>void;settings:AppSettings}){
 const labels=mapCopy(settings.language);
 const[offline,setOffline]=useState(false),[offlineBuilder,setOfflineBuilder]=useState(false),[resultOpen,setResultOpen]=useState(true),[plannerMode,setPlannerMode]=useState(false),[exportStatus,setExportStatus]=useState(''),[directoryOpen,setDirectoryOpen]=useState(false);
 const[geoJsonProgress,setGeoJsonProgress]=useState<GeoJsonExportProgress>();
 const[planPoints,setPlanPoints]=useState<FlightPoint[]>(()=>{try{return JSON.parse(localStorage.getItem('aeris-flight-plan')||'[]')}catch{return[]}});
 const[radiusKm,setRadiusKm]=useState(()=>{const stored=Number(localStorage.getItem('aeris-flight-radius'));return stored>=.5&&stored<=50?stored:20});
 const mapCanvasRef=useRef<MapCanvasHandle>(null);
 useEffect(()=>{if(location)setResultOpen(true)},[location?.lat,location?.lng]);
 const updatePlan=(points:FlightPoint[])=>{setPlanPoints(points);localStorage.setItem('aeris-flight-plan',JSON.stringify(points))};
 const updateRadius=(radius:number)=>{setRadiusKm(radius);localStorage.setItem('aeris-flight-radius',String(radius))};
 const addPlanPoint=(point:Location)=>updatePlan([...planPoints,{...point,id:newId()}].slice(-40));
 const saveCurrentRoute=()=>{if(planPoints.length<2)return;const route:SavedRoute={id:newId(),name:`${planPoints[0].name} → ${planPoints[planPoints.length-1].name}`,savedAt:new Date().toISOString(),points:planPoints,radiusKm,distanceKm:flightDistance(planPoints)};saveRoute(route);setExportStatus('Route saved to your flight library.');window.setTimeout(()=>setExportStatus(''),3200)};
 const runMapExport=async(kind:'geojson'|'snapshot')=>{
  setExportStatus(kind==='geojson'?'Preparing visible vectors…':'Rendering clean snapshot…');
  if(kind==='geojson')setGeoJsonProgress({percent:1,stage:'Starting official viewport export',features:0});
  try{
   if(kind==='geojson')await mapCanvasRef.current?.downloadVisibleGeoJson(location?.name,progress=>setGeoJsonProgress(progress));
   else await mapCanvasRef.current?.downloadCleanSnapshot(location?.name);
   setExportStatus(kind==='geojson'?'Compact GeoJSON downloaded, ready for geojson.io.':'Clean map PNG downloaded.');
   if(kind==='geojson')window.setTimeout(()=>setGeoJsonProgress(undefined),3000);
  }catch(reason){
   setExportStatus(reason instanceof Error?reason.message:'Export failed.');
   setGeoJsonProgress(undefined);
  }
  window.setTimeout(()=>setExportStatus(''),4200);
 };
 const exporting=Boolean(geoJsonProgress&&geoJsonProgress.percent<100);
 return <main className={`mapPage${plannerMode?' plannerActive':''}`}>
  <Suspense fallback={<div className="mapHost"><div className="mapLoading" role="status"><span />Loading interactive map…</div></div>}>
   <MapCanvas ref={mapCanvasRef} location={location} weather={weather} weatherError={weatherError} onPick={choose} settings={settings} plannerMode={plannerMode} planPoints={planPoints} flightRadiusKm={radiusKm} onPlanPoint={addPlanPoint}/>
  </Suspense>
  <div className="mapSearch"><SearchBox compact onLocation={choose} language={settings.language}/></div>
  <button className="mapDirectoryTrigger liquid" onClick={()=>setDirectoryOpen(value=>!value)} aria-label="Open airspace sources and downloads" aria-expanded={directoryOpen}><Layers3/><span>Sources</span></button>
  <div className={`mapPanel airspaceDirectory liquid${directoryOpen?' compactOpen':''}`}>
   <button className="compactPanelClose" onClick={()=>setDirectoryOpen(false)} aria-label="Close airspace directory"><X/></button>
   <div className="eyebrow">Verified airspace directory</div>
   <div className="directoryStats"><span><b>{COVERAGE.a}</b> live maps</span><span><b>{COVERAGE.b}</b> handoffs</span><i><span className="liveDot"/> Active</i></div>
   <p>Official layers load only inside their national coverage. Import a zone file on this device to load its boundaries and explanations. {COVERAGE.c>0?`The remaining ${COVERAGE.c} ISO regions have no reviewed source yet. `:'Every ISO region has an entry. '}Street and Satellite basemaps work worldwide. Spain includes the Canary Islands; Portugal includes Madeira and the Azores. The UK layer is permanent AIRAC data, not temporary NOTAMs.</p>
   <div className="directoryLinks"><a href="https://experience.arcgis.com/experience/9d098dbc738e436f9525fdb4ef443f61" target="_blank" rel="noreferrer">Norway official map<ExternalLink size={11} className="extIcon" aria-hidden="true"/></a><a href="https://utm.dronespace.at/avm/" target="_blank" rel="noreferrer">Austria Dronespace<ExternalLink size={11} className="extIcon" aria-hidden="true"/></a></div>
   <ZoneImportPanel/><div className="directoryActions">
    <button onClick={()=>setOfflineBuilder(true)} disabled={!location}>{offline?<><Check/>Offline package saved</>:<><Download/>Download offline area</>}</button>
    <button onClick={()=>void runMapExport('geojson')} disabled={exporting}><Download/>{exporting?'Exporting…':'Download visible GeoJSON'}</button>
    <button onClick={()=>void runMapExport('snapshot')}><Camera/>Clean map PNG</button>
   </div>
   {exportStatus&&<small className="exportStatus">{exportStatus}</small>}
   <small className="directoryNotice">Germany exports exact flight-critical official geometry only, keeping files practical; high-volume conservation and visual-detail layers remain on the map. Canada shows open airport and park data; use the NRC Drone Site Selection Tool for complete airspace because its NAV CANADA-derived geometry cannot be redistributed.</small>
  </div>
  {geoJsonProgress&&<div className="exportDownloadProgress liquid" role="status" aria-live="polite">
   <div className="exportProgressRing" style={{'--export-progress':`${geoJsonProgress.percent*3.6}deg`} as React.CSSProperties}><span>{geoJsonProgress.percent}%</span></div>
   <div className="exportProgressCopy"><small>Visible geojson</small><b>{geoJsonProgress.stage}</b><span>{geoJsonProgress.features.toLocaleString()} features</span><i><b style={{width:`${Math.max(3,geoJsonProgress.percent)}%`}}/></i></div>
  </div>}
  <FlightPlanner active={plannerMode} points={planPoints} selected={location} radiusKm={radiusKm} language={settings.language} onToggle={()=>setPlannerMode(value=>!value)} onUndo={()=>updatePlan(planPoints.slice(0,-1))} onClear={()=>updatePlan([])} onCheck={choose} onAddSelected={addPlanPoint} onRemove={index=>updatePlan(planPoints.filter((_,pointIndex)=>pointIndex!==index))} onReverse={()=>updatePlan([...planPoints].reverse())} onSave={saveCurrentRoute} onRadiusChange={updateRadius}/>
  {offlineBuilder&&location&&<OfflineDownloadPanel location={location} weather={weather} zoneInfo={zoneInfo} onClose={()=>setOfflineBuilder(false)} onSaved={()=>{setOffline(true);setExportStatus('Offline area saved. It will be selected automatically without a connection.')}}/>}
  {!plannerMode&&(location&&resultOpen?<ResultCard location={location} weather={weather} weatherError={weatherError} zoneInfo={zoneInfo} onSave={save} isSaved={isSaved} onClose={()=>setResultOpen(false)} language={settings.language}/>:location?<button className="reopenResult liquid" onClick={()=>setResultOpen(true)}>{labels.showLocation}</button>:<div className="emptyCheck liquid"><Compass/><b>{labels.tapMap}</b><span>{labels.mapDetails}</span></div>)}
 </main>
}

const WeatherIcon=({hour}:{hour:WeatherHour})=>{
 const kind=weatherCodeKind(hour.weatherCode);
 if(kind==='thunderstorm')return <CloudLightning aria-hidden="true"/>;
 if(kind==='snow')return <Snowflake aria-hidden="true"/>;
 if(kind==='rain')return <CloudRain aria-hidden="true"/>;
 if(kind==='cloudy'||kind==='fog'||kind==='unknown')return <Cloud aria-hidden="true"/>;
 return <CloudSun aria-hidden="true"/>;
};
function WeatherPage({location,weather,error,choose,language}:{location?:Location;weather?:Weather;error:string;choose:(l:Location)=>void;language:string}){
 const [selected,setSelected]=useState(0),c=screenCopy(language);
 const hour=weather?.hourly[selected];
 const best=useMemo(()=>{const all=weather?.hourly.slice(0,24).map((x,i)=>({...x,index:i}))??[],day=all.filter(x=>x.isDay);return(day.length?day:all).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,3)},[weather]);
 const selectedLabel=hour?formatForecastTime(hour.time,weather?.timezone??'UTC',language,{weekday:'long',hour:'2-digit',minute:'2-digit'}):'';
 const status=weather?.offlineSnapshot||weather?.stale?mapCopy(language).forecastSaved:weather?c.weatherEyebrow:location?mapCopy(language).weatherLoading:c.chooseFlight;
 const tone=hour?(hour.score>=75?'good':hour.score>=50?'fair':'poor'):'fair';
 return <main className="page wxPage">
  {location?<>
   <div className="wxBar"><div className="wxPlace"><Navigation size={15}/><b>{location.name}</b></div><div className="wxStatus">{weather&&!weather.stale&&!weather.offlineSnapshot&&<i className="liveDot"/>}<span>{status}</span>{weather?.retrievedAt&&<span>{formatForecastTime(weather.retrievedAt/1000,weather.timezone,language,{hour:'2-digit',minute:'2-digit'})}</span>}</div></div>
   {weather&&hour?<>
    <section className={`wxHero ${tone}`}>
     <div className="wxNow"><small>{selectedLabel}</small><div className="wxTemp">{Math.round(hour.temperature)}<sup>°</sup></div><p>{hour.isDay?c.daylight:c.afterDark}</p></div>
     <div className="wxGauge" role="img" aria-label={`${c.weatherScore} ${hour.score}`}><svg viewBox="0 0 200 110" aria-hidden="true"><path className="wxTrack" d="M16 100 A84 84 0 0 1 184 100" pathLength="1"/><path className="wxFill" d="M16 100 A84 84 0 0 1 184 100" style={{strokeDasharray:`${hour.score/100} 1`}}/></svg><div><strong>{hour.score}</strong><span>{quality(hour.score)}</span></div></div>
     <p className="wxSentence">{hour.wind<20?c.manageable:c.windCare} {hour.rainProbability<25?c.lowPrecipitation:c.precipitationElevated}</p>
    </section>
    <section className="wxTiles">
     <WxTile icon={<Wind/>} label={c.wind} value={`${hour.wind}`} unit="km/h" hint={`${c.wind} 80 m ${hour.wind80===null||hour.wind80===undefined?'-':Math.round(hour.wind80)} km/h`} extra={`${hour.gusts} km/h`} level={Math.min(100,Math.max(hour.wind,hour.wind80??0)/45*100)} dir={hour.windDirection}/>
     <WxTile icon={<CloudRain/>} label={c.precipitationProbability} value={`${hour.rainProbability}`} unit="%" hint={`${hour.rain} mm`} level={hour.rainProbability}/>
     <WxTile icon={<Cloud/>} label={c.cloud} value={`${hour.cloud}`} unit="%" hint={hour.isDay?c.daylight:c.afterDark} level={hour.cloud}/>
     <WxTile icon={<Eye/>} label={c.visibility} value={`${Math.round(hour.visibility/1000)}`} unit="km" hint={hour.visibility<5000?c.visibilityLow:''} level={Math.min(100,hour.visibility/30000*100)}/>
    </section>
    <section className="wxBest"><h2>{c.best}</h2><div>{best.map((item,rank)=><button key={item.time} className={`${item.index===selected?'on ':''}${item.score>=75?'good':item.score>=50?'fair':'poor'}`} onClick={()=>setSelected(item.index)}><span>{formatForecastTime(item.time,weather.timezone,language,{hour:'2-digit',minute:'2-digit'})}</span><b>{item.score}</b><small>{rank===0?c.topToday:`#${rank+1}`}</small></button>)}</div></section>
    <section className="wxHours"><h2>{c.tapHour}</h2><div className="wxStrip" role="listbox" aria-label={c.weatherEyebrow}>{weather.hourly.slice(0,24).map((item,index)=><button key={item.time} role="option" aria-selected={index===selected} className={`${index===selected?'on ':''}${item.isDay?'':'night'}`} onClick={()=>setSelected(index)}><small>{index===0?c.now:formatForecastTime(item.time,weather.timezone,language,{hour:'2-digit'})}</small><WeatherIcon hour={item}/><span className="wxBar2"><i style={{height:`${Math.max(8,item.score)}%`}}/></span><b>{Math.round(item.temperature)}°</b><em>{item.wind}</em></button>)}</div><div className="wxLegend"><span>{Math.round(hour.temperature)}° · km/h</span></div></section>
    <p className="wxNote">{c.precipitationNote} {c.weatherScoreNote} Weather models by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer noopener">Open-Meteo</a> under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer noopener">CC BY 4.0</a>.</p>
    <Disclaimer/>
   </>:error?<div className="wxEmpty"><CloudRain/><div><b>{mapCopy(language).weatherUnavailable}</b><p>{error}</p></div></div>:<div className="wxEmpty"><div className="wxPulse"/><b>{c.reading}</b></div>}
  </>:<section className="wxEmpty wxStart"><CloudSun/><div><h1>{c.chooseFlight}</h1><p>{c.chooseFlightBody}</p></div><SearchBox onLocation={choose} language={language}/></section>}
 </main>
}
function WxTile({icon,label,value,unit,hint,level,dir,extra}:{icon:React.ReactNode;label:string;value:string;unit:string;hint:string;level:number;dir?:number|null;extra?:string}){return <div className="wxTile"><div className="wxTileHead">{icon}<span>{label}</span>{dir!=null&&<i className="wxDir" style={{transform:`rotate(${dir+180}deg)`}}><Navigation size={14}/></i>}</div><div className="wxValue">{value}<small>{unit}</small></div><div className="wxMeter"><i style={{width:`${Math.max(4,level)}%`}}/></div><div className="wxHint">{hint}{extra&&<span>{extra}</span>}</div></div>}

function AiPage({location,weather,zoneInfo,saved}:{location?:Location;weather?:Weather;zoneInfo?:ZoneInfo;saved:number}){
 type Message={question:string;answer?:string;error?:string;provider?:string;sourceUrl?:string;sourceName?:string};
 const [question,setQuestion]=useState(''),[messages,setMessages]=useState<Message[]>([]);
 const [apiKey,setApiKey]=useState(()=>sessionStorage.getItem('aeris-openrouter-key')??''),[keyStatus,setKeyStatus]=useState<'idle'|'testing'|'connected'|'error'>('idle'),[keyMessage,setKeyMessage]=useState(''),[busy,setBusy]=useState(false);
 const quickQuestions=['Can I fly here?','Explain the visible zones','What is the weather risk?','Best time in 24 hours?'];
 const testKey=async()=>{setKeyStatus('testing');setKeyMessage('Checking this key…');try{await validateOpenRouterKey(apiKey);sessionStorage.setItem('aeris-openrouter-key',apiKey.trim());setKeyStatus('connected');setKeyMessage('Connected to the free Hunyuan model.')}catch(error){setKeyStatus('error');setKeyMessage(error instanceof Error?error.message:'The key could not be validated.')}};
 const disconnect=()=>{sessionStorage.removeItem('aeris-openrouter-key');setApiKey('');setKeyStatus('idle');setKeyMessage('')};
 const ask=async(text=question)=>{const clean=text.trim();if(!clean||busy)return;setQuestion('');setBusy(true);const index=messages.length,sourceUrl=zoneInfo?.sourceUrl,sourceName=zoneInfo?.sourceName;setMessages(value=>[...value,{question:clean,sourceUrl,sourceName}]);try{if(apiKey.trim()){const response=await askOpenRouter({question:clean,location,weather,zoneInfo},apiKey);setMessages(value=>value.map((message,i)=>i===index?{...message,answer:response.answer,provider:response.model}:message))}else{setMessages(value=>value.map((message,i)=>i===index?{...message,answer:answerFlightQuestion({question:clean,location,weather,zoneInfo}),provider:'On-device flight rules'}:message))}}catch(error){setMessages(value=>value.map((message,i)=>i===index?{...message,error:error instanceof Error?error.message:'The AI request failed.'}:message))}finally{setBusy(false)}};
 return <main className="page aiPage">
  <div className="aiHeader"><div><div className="eyebrow">Aeris copilot, grounded flight context</div><h1>Ask the flight,<br/><i>not the dashboard.</i></h1><p>Turn the location, forecast and official-zone context already in Aeris into a clear next step. The assistant explains evidence; it never invents permission.</p></div><div className="aiPulse"><Bot/><i/><span>Context<br/>Online</span></div></div>
  <section className="aiTrustLedger"><article><Database/><span><small>What it can see</small><b>Loaded flight context</b></span></article><article><Sparkles/><span><small>How it answers</small><b>On-device or OpenRouter</b></span></article><article><ShieldCheck/><span><small>What stays off-limits</small><b>Legal clearance claims</b></span></article></section>
  <section className="copilotGrid">
   <div className="chatPanel liquid">
    <div className="chatTop"><div className="aiAvatar"><Sparkles/></div><div><b>Aeris Copilot</b><span><i/> {apiKey.trim()?'OpenRouter enabled':'Ready on this device'}</span></div><small>{location?'Context loaded':'Waiting for a map point'}</small></div>
    <div className="chatBody">{messages.length===0?<div className="assistantWelcome"><div className="assistantMessage"><b>{location?`I’m ready for ${location.name}.`:'Ready when you are.'}</b><p>{location?`I can compare ${weather?'the live forecast, ':''}${zoneInfo?'visible zone context and the official source':'the data loaded for this point'}. Ask for a plain-language flight read.`:'Select a location on the map, then come back for a grounded explanation.'}</p></div><div className="starterPrompts"><small>Start with a flight question</small>{quickQuestions.map(text=><button key={text} onClick={()=>ask(text)}>{text}<ArrowRight/></button>)}</div></div>:messages.map((message,index)=><div key={index} className="conversation"><div className="userMessage">{message.question}</div><div className={`assistantMessage${message.error?' error':''}`}><b>{message.error?'Could not answer':'Aeris Copilot'}</b><MarkdownAnswer text={message.error??message.answer??'Thinking…'}/>{message.sourceUrl&&<a className="answerSource" href={message.sourceUrl} target="_blank" rel="noreferrer noopener"><ShieldCheck/> Open {message.sourceName??'official aviation source'} <ArrowRight/></a>}{message.provider&&<small>{message.provider}</small>}</div></div>)}</div>
    <div className="chatInput"><input value={question} disabled={busy} onChange={event=>setQuestion(event.target.value)} onKeyDown={event=>event.key==='Enter'&&ask()} placeholder={busy?'Aeris is checking the context…':'Ask about this flight context…'}/><span>Enter to send</span><button disabled={busy} onClick={()=>ask()} aria-label="Send"><Send/></button></div>
   </div>
   <aside className="contextRail">
    <div className="contextCard liquid"><small>Active context</small><b>{location?.name??'No location selected'}</b><span><Navigation/> {location?`${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}`:'Choose a point on the map'}</span><span><CloudSun/> {weather?`${weather.score}/100 weather · ${weather.wind} km/h wind`:'Weather waiting'}</span><span><Layers3/> {zoneInfo?`${zoneInfo.zones.length} zones · ${zoneInfo.sourceName}`:'Official source waiting'}</span><span><Heart/> {saved} saved {saved===1?'place':'places'}</span></div>
    <div className="localAssistantCard liquid"><small>On-device, no key</small><b>Private fallback, always ready</b><p>Uses the weather and airspace data already loaded in this tab. No provider setup or account is required.</p></div>
    <div className={`openRouterCard liquid ${keyStatus}`}><small>Openrouter, optional</small><b>Bring a free AI model</b><p>The key stays only in this browser tab and is sent solely to OpenRouter when you ask a question.</p><div className="keyRow"><input type="password" autoComplete="off" value={apiKey} onChange={event=>{setApiKey(event.target.value);setKeyStatus('idle');setKeyMessage('')}} placeholder="sk-or-v1-…"/><button onClick={testKey} disabled={keyStatus==='testing'}>{keyStatus==='testing'?'Testing…':'Test key'}</button></div>{keyMessage&&<span className="keyStatus">{keyMessage}</span>}<small className="modelName">{OPENROUTER_MODEL}</small>{apiKey&&<button className="disconnectKey" onClick={disconnect}>Remove from this tab</button>}</div>
    <div className="aiSafety"><ShieldCheck/><p>No legal permission claims. Always verify the responsible official aviation source.</p></div>
   </aside>
  </section>
 </main>
}

function SavedPage({saved,routes,choose,openRoute,remove,removeRoute,update,language}:{language:string;saved:SavedPlace[];routes:SavedRoute[];choose:(l:Location)=>void;openRoute:(route:SavedRoute)=>void;remove:(id:string)=>void;removeRoute:(id:string)=>void;update:(id:string,changes:Partial<SavedPlace>)=>void}){
 const L=libCopy(language),[tab,setTab]=useState<'places'|'routes'|'sources'|'storage'>('places'),[editing,setEditing]=useState(''),[offline,setOffline]=useState<OfflinePack[]>([]),[offlineAction,setOfflineAction]=useState(''),[offlineProgress,setOfflineProgress]=useState<OfflineDownloadProgress>();
 const loadOffline=()=>void getOfflinePacks().then(setOffline).catch(()=>setOffline([]));
 useEffect(()=>{loadOffline();window.addEventListener('aeris-offline-packages-changed',loadOffline);return()=>window.removeEventListener('aeris-offline-packages-changed',loadOffline)},[]);
 const updatePack=async(pack:OfflinePack)=>{setOfflineAction(pack.id);setOfflineProgress(undefined);try{await refreshOfflinePack(pack.id,setOfflineProgress);loadOffline()}finally{setOfflineAction('');setOfflineProgress(undefined)}};
 const testPack=async(pack:OfflinePack)=>{setOfflineAction(pack.id);try{const result=await verifyOfflinePack(pack);if(!result.ok)throw new Error('This package is incomplete. Update it before testing.');setOfflineTestMode(true);choose(pack.location)}finally{setOfflineAction('')}};
 const removePack=async(id:string)=>{await deleteOfflinePack(id);loadOffline()};
 return <main className="page libPage"><div className="libHead"><div><h1>{L.title}</h1><p>{L.subtitle}</p></div><dl className="libCounts"><div><dt>{L.places}</dt><dd>{saved.length}</dd></div><div><dt>{L.routes}</dt><dd>{routes.length}</dd></div><div><dt>{L.offline}</dt><dd>{offline.length}</dd></div></dl></div>
 <div className="libTabs" role="tablist">{([['places',L.places,<Heart/>,saved.length],['routes',L.routes,<Route/>,routes.length],['sources',L.sources,<Layers3/>,0],['storage',L.offline,<Database/>,offline.length]] as const).map(([id,label,icon,n])=><button key={id} role="tab" aria-selected={tab===id} className={tab===id?'on':''} onClick={()=>setTab(id)}>{icon}<span>{label}</span>{n>0&&<em>{n}</em>}</button>)}</div>
 {tab==='places'&&(saved.length?<section className="libGrid">{[...saved].sort((x,y)=>Number(!!y.favorite)-Number(!!x.favorite)).map(place=>{const score=place.weather?.score??place.score;const tone=score===undefined?'':score>=75?'good':score>=50?'fair':'poor';return <article className={`libCard${place.favorite?' fav':''}`} key={place.id}>
  <div className="libTop"><div><h3>{place.name}</h3><small>{new Date(place.savedAt).toLocaleDateString()}{place.airspace?.countryCode?` · ${place.airspace.countryCode}`:''} · {place.lat.toFixed(3)}, {place.lng.toFixed(3)}</small></div><button className={`libStar${place.favorite?' on':''}`} onClick={()=>update(place.id,{favorite:!place.favorite})} aria-pressed={!!place.favorite} aria-label={place.favorite?L.unfavorite:L.favorite}><Star fill={place.favorite?'currentColor':'none'}/></button></div>
  <div className="libStats"><div className={tone}><b>{score??'-'}</b><span>{L.score}</span></div><div><b>{place.weather?.wind??'-'}</b><span>km/h {L.windKmh}</span></div><div><b>{place.airspace?.zoneCount??'-'}</b><span>{L.zones}</span></div></div>
  {place.airspace&&<p className="libSource"><ShieldCheck/><span>{place.airspace.sourceName}</span></p>}
  {editing===place.id?<div className="libNoteEdit"><textarea autoFocus defaultValue={place.note??''} placeholder={L.notePlaceholder} onBlur={event=>update(place.id,{note:event.target.value.trim()})}/><button onClick={()=>setEditing('')}><Check/> {L.done}</button></div>:<button className="libNote" onClick={()=>setEditing(place.id)}><Pencil/><span>{place.note||L.addNote}</span></button>}
  <div className="libActions"><button className="primary" onClick={()=>choose(place)}>{L.openMap} <ArrowRight/></button><button className="danger" onClick={()=>remove(place.id)} aria-label={`${L.remove} ${place.name}`}><Trash2/></button></div>
 </article>})}</section>:<section className="libEmpty"><Heart/><h2>{L.emptyTitle}</h2><p>{L.emptyBody}</p><button onClick={()=>choose({lat:52.52,lng:13.405,name:'Berlin, Germany'})}>{L.explore} <ArrowRight/></button></section>)}
 {tab==='routes'&&(routes.length?<section className="libGrid">{routes.map(route=><article className="libCard" key={route.id}><div className="libTop"><div><h3>{route.name}</h3><small>{new Date(route.savedAt).toLocaleDateString()} · {route.points.length} {L.waypoints}</small></div></div><div className="libStats two"><div><b>{route.distanceKm.toFixed(route.distanceKm<10?2:1)}</b><span>km {L.kmPath}</span></div><div><b>{route.radiusKm}</b><span>km {L.kmRadius}</span></div></div><ol className="libWay">{route.points.slice(0,4).map((point,i)=><li key={point.id}><i>{i+1}</i><span>{point.name}</span></li>)}{route.points.length>4&&<li className="more">+{route.points.length-4} {L.more}</li>}</ol><div className="libActions"><button className="primary" onClick={()=>openRoute(route)}>{L.loadRoute} <ArrowRight/></button><button className="danger" onClick={()=>removeRoute(route.id)} aria-label={`${L.remove} ${route.name}`}><Trash2/></button></div></article>)}</section>:<section className="libEmpty"><Route/><h2>{L.noRoutes}</h2><p>{L.noRoutesBody}</p></section>)}
 {tab==='sources'&&<SourcePanel/>}
 {tab==='storage'&&<section className="offlineLibrary">{offline.length?offline.map(pack=><article className="offlineCard liquid" key={pack.id}><WifiOff/><div><small>OFFLINE PACKAGE · {pack.metadata.country.toUpperCase()} · {new Date(pack.metadata.updatedAt).toLocaleDateString()}</small><h3>{pack.name}</h3><p>{formatBytes(pack.metadata.sizeBytes)} · {pack.metadata.itemCount.toLocaleString()} items · {pack.config.basemapType??pack.metadata.basemapType??'street'} map · zoom {pack.config.basemapMaxZoom??pack.metadata.basemapMaxZoom??'-'}{pack.metadata.layers.length?` + ${pack.metadata.layers.map(layer=>layer==='basic'?'infrastructure':layer).join(', ')}`:''}</p><span>{pack.config.scope}{pack.metadata.radiusKm?` · ${pack.metadata.radiusKm} km radius`:''} · v{pack.metadata.version}{isOfflinePackStale(pack)?' · Update available':' · Verified'}</span>{offlineAction===pack.id&&offlineProgress&&<div className="offlineInlineProgress"><i><b style={{width:`${offlineProgress.percent}%`}}/></i><small>{offlineProgress.stage} · {offlineProgress.items.toLocaleString()} items</small></div>}<em>{pack.notice}</em></div><div className="offlineActions"><button onClick={()=>choose(pack.location)}>Open <ArrowRight/></button><button onClick={()=>void testPack(pack)} disabled={offlineAction===pack.id}><WifiOff/> Test offline</button><button onClick={()=>void updatePack(pack)} disabled={offlineAction===pack.id}><RefreshCw/> {offlineAction===pack.id?'Working…':'Update'}</button><button onClick={()=>downloadGeoJson(pack)}><Download/> GeoJSON</button><button className="delete" onClick={()=>void removePack(pack.id)}><Trash2/> Delete</button></div></article>):<div className="storagePanel liquid"><WifiOff/><div><h2>No offline packages yet</h2><p>Choose a point on the map and use “Download offline area”. Packages cover a country, a city or a custom radius, with a street or satellite map. Official layers are included wherever redistribution is allowed.</p></div></div>}{offline.length>0&&<button className="danger" onClick={()=>void deleteAllOfflinePacks().then(loadOffline)}>Delete all offline packages</button>}</section>}
 <Disclaimer/></main>
}

function Settings({settings,update,close}:{settings:AppSettings;update:(settings:AppSettings)=>void;close:()=>void}){
 const dialogRef=useRef<HTMLElement>(null),closeRef=useRef(close);closeRef.current=close;
 useEffect(()=>{
  const previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;
  document.body.style.overflow='hidden';dialogRef.current?.querySelector<HTMLButtonElement>('.close')?.focus();
  const onKeyDown=(event:KeyboardEvent)=>{
   if(event.key==='Escape'){event.preventDefault();closeRef.current();return}
   if(event.key!=='Tab')return;
   const controls=Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),[tabindex="0"]')??[]).filter(control=>control.getClientRects().length>0);
   const first=controls[0],last=controls[controls.length-1];
   if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}
   else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}
  };
  document.addEventListener('keydown',onKeyDown);
  return()=>{document.body.style.overflow=overflow;document.removeEventListener('keydown',onKeyDown);previous?.focus()};
 },[]);
 const selected=SUPPORTED_LANGUAGES.find(([code])=>code===settings.language),[languageQuery,setLanguageQuery]=useState(selected?.[1]??settings.language),c=screenCopy(settings.language);return <div className="modalShade" role="dialog" aria-modal="true" aria-labelledby="settings-title"><section ref={dialogRef} className="settings liquid"><button className="close" onClick={close} aria-label="Close settings">×</button><div className="eyebrow">{c.preferences}</div><h2 id="settings-title">{c.preferencesTitle}</h2><label>{c.language}<input className="languageSearch" list="aeris-language-list" value={languageQuery} onChange={event=>{const typed=event.target.value;setLanguageQuery(typed);const value=typed.toLowerCase();const match=SUPPORTED_LANGUAGES.find(([code,name])=>code===value||name.toLowerCase()===value);if(match)update({...settings,language:match[0]})}} onBlur={()=>setLanguageQuery(SUPPORTED_LANGUAGES.find(([code])=>code===settings.language)?.[1]??settings.language)} placeholder={c.searchLanguages}/><datalist id="aeris-language-list">{SUPPORTED_LANGUAGES.map(([code,name])=><option value={name} key={code}>{code.toUpperCase()}</option>)}</datalist><small>{c.languageHelp}</small></label><label>{c.overlayDetail}<select value={settings.renderDetail} onChange={event=>update({...settings,renderDetail:event.target.value as AppSettings['renderDetail']})}><option value="efficient">Efficient · nearby essentials</option><option value="balanced">Balanced · recommended</option><option value="maximum">Maximum · farther and denser</option></select><small>{c.detailHelp}</small></label><label className="toggleSetting"><span>AI copilot<small>Show the AI page and selector tab. Disabled by default; enable only when you want it.</small></span><input type="checkbox" checked={settings.showAi} onChange={event=>update({...settings,showAi:event.target.checked})}/></label><label className="toggleSetting"><span>3D terrain<small>Show mountains and elevation with a tilted map. Uses extra data and battery.</small></span><input type="checkbox" checked={settings.terrain3d} onChange={event=>update({...settings,terrain3d:event.target.checked})}/></label><label className="toggleSetting"><span>Hide layers when zoomed out<small>Hides zone layers below a regional zoom and draws only the country in view. On by default on phones, off on computers.</small></span><input type="checkbox" checked={Boolean(settings.limitZoneZoom)} onChange={event=>update({...settings,limitZoneZoom:event.target.checked})}/></label><label className="glassSlider"><span>{c.glass} <b>{Math.round(settings.glassOpacity*100)}%</b></span><input type="range" min=".38" max=".92" step=".01" value={settings.glassOpacity} onChange={event=>update({...settings,glassOpacity:Number(event.target.value)})}/><i style={{width:`${settings.glassOpacity*100}%`}}/></label><label className="toggleSetting"><span>{c.reduce}<small>{c.reduceHelp}</small></span><input type="checkbox" checked={settings.reducedMotion} onChange={event=>update({...settings,reducedMotion:event.target.checked})}/></label><button className="primary" onClick={close}><Check/> {c.savePreferences}</button></section></div>}
