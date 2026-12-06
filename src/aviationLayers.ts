import type {Map as MapLibreMap} from 'maplibre-gl';
import rings from './data/airportRings.json';
const RING_KM=rings as Record<string,number>;
const COVERED=new Set<string>(__COVERED__.split(','));
// Countries with no usable official zone data get an estimated buffer so airports are never left bare.
export const estimatedRingKm=(cc:string,t:number)=>RING_KM[cc]&&t<=1?RING_KM[cc]:COVERED.has(cc)||RING_KM[cc]?0:t<=1?5:t===2?1.5:0;
export const isEstimatedCountry=(cc:string)=>!COVERED.has(cc)&&!RING_KM[cc];
export function airportRows():Promise<[number,number,number,string,string,string][]>{return fetch(DATA).then(r=>{if(!r.ok)throw new Error('airports');return r.json()})}
// Airports and heliports: OurAirports (public domain). Protected areas: OpenStreetMap via OpenMapTiles (ODbL), not WDPA.
export const AVIATION_LAYER_IDS=['aviation-rings','aviation-parks-fill','aviation-parks-line','aviation-airports','aviation-heliports','aviation-labels','aviation-heliport-labels'];
const DATA=`${import.meta.env.BASE_URL}data/airports.json`;
let cache:Promise<any>|null=null;
function load(){
  cache??=fetch(DATA).then(r=>{if(!r.ok)throw new Error('airports');return r.json()}).then((rows:[number,number,number,string,string,string][])=>({type:'FeatureCollection' as const,features:rows.map(([lng,lat,t,name,code,cc])=>{const km=estimatedRingKm(cc,t),est=isEstimatedCountry(cc)&&km>0?1:0;return{type:'Feature' as const,geometry:{type:'Point' as const,coordinates:[lng,lat]},properties:{t,name,code,e:est,k:km?km*1000/(78271.517*Math.cos(lat*Math.PI/180)):0}}})})).catch(e=>{cache=null;throw e});
  return cache;
}
export function ensureAviationLayers(map:MapLibreMap,visible:boolean){
  const vis=visible?'visible' as const:'none' as const;
  if(!map.getSource('aviation-parks'))map.addSource('aviation-parks',{type:'vector',url:'https://tiles.openfreemap.org/planet',attribution:'Protected areas © OpenStreetMap · OpenMapTiles'});
  const parkFilter=['in',['get','class'],['literal',['national_park','protected_area','nature_reserve']]] as any;
  if(!map.getLayer('aviation-parks-fill'))map.addLayer({id:'aviation-parks-fill',type:'fill',source:'aviation-parks','source-layer':'park',minzoom:5,filter:parkFilter,layout:{visibility:vis},paint:{'fill-color':'#4fae7a','fill-opacity':['interpolate',['linear'],['zoom'],5,.08,12,.16] as any}});
  if(!map.getLayer('aviation-parks-line'))map.addLayer({id:'aviation-parks-line',type:'line',source:'aviation-parks','source-layer':'park',minzoom:7,filter:parkFilter,layout:{visibility:vis},paint:{'line-color':'#4fae7a','line-width':1,'line-dasharray':[3,2],'line-opacity':.7}});
  if(!map.getSource('aviation-points'))map.addSource('aviation-points',{type:'geojson',data:{type:'FeatureCollection',features:[]},attribution:'Airports: OurAirports'});
  const ring=(color:string,r:number)=>({'circle-color':color,'circle-radius':['interpolate',['linear'],['zoom'],5,r*.6,12,r*1.5] as any,'circle-stroke-color':'#0b0c0f','circle-stroke-width':1});
  if(!map.getLayer('aviation-rings'))map.addLayer({id:'aviation-rings',type:'circle',source:'aviation-points',minzoom:6,filter:['>',['get','k'],0],layout:{visibility:vis},paint:{'circle-radius':['interpolate',['exponential',2],['zoom'],0,['get','k'],22,['*',['get','k'],4194304]] as any,'circle-color':['case',['==',['get','e'],1],'#ffb84d','#ff455d'] as any,'circle-opacity':.12,'circle-stroke-color':['case',['==',['get','e'],1],'#ffb84d','#ff455d'] as any,'circle-stroke-width':1.2,'circle-stroke-opacity':.7,'circle-pitch-alignment':'map'}},'aviation-parks-fill');
  if(!map.getLayer('aviation-airports'))map.addLayer({id:'aviation-airports',type:'circle',source:'aviation-points',minzoom:5,filter:['<=',['get','t'],['step',['zoom'],1,8,2]] as any,layout:{visibility:vis},paint:ring('#6cb4ff',5)});
  if(!map.getLayer('aviation-heliports'))map.addLayer({id:'aviation-heliports',type:'circle',source:'aviation-points',minzoom:11,filter:['==',['get','t'],3],layout:{visibility:vis},paint:ring('#ffb84d',4)});
  const label=(id:string,minzoom:number,filter:any)=>{if(!map.getLayer(id))map.addLayer({id,type:'symbol',source:'aviation-points',minzoom,filter,layout:{visibility:vis,'text-field':['get','name'],'text-size':11,'text-offset':[0,1.1],'text-anchor':'top','text-optional':true,'text-font':['Open Sans Semibold','Arial Unicode MS Regular']},paint:{'text-color':'#e8ecf2','text-halo-color':'#0b0c0f','text-halo-width':1.2}})};
  label('aviation-labels',8.5,['<=',['get','t'],2]);
  label('aviation-heliport-labels',13.5,['==',['get','t'],3]);
  const src=map.getSource('aviation-points') as any;
  void load().then(d=>{if(map.getSource('aviation-points')===src)src.setData(d)}).catch(()=>{});
}
