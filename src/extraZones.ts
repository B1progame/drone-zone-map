import manifest from './data/extraZones.json';
import {zoneExplanation} from './zoneExplanation';
import type { Location, ZoneDetail, ZoneInfo } from './types';

export type ExtraZoneSource={code:string;name:string;source:string;url:string;file:string;bounds:[number,number,number,number];kind:string;licence:string;licenceUrl:string;updated:string;codes?:string[];private?:boolean};
// Optional private feeds (gitignored): data the owner may view locally but must not redistribute.
const privateManifests=import.meta.glob('./data/private/*.json',{eager:true,import:'default'}) as Record<string,unknown>;
const privateSources=Object.values(privateManifests).flat().map(item=>({...(item as ExtraZoneSource),private:true}));
export const EXTRA_ZONE_SOURCES=[...(manifest as unknown as ExtraZoneSource[]),...privateSources] as ExtraZoneSource[];
export const extraZoneCodes=new Set(EXTRA_ZONE_SOURCES.flatMap(item=>item.codes??[item.code]));
export const extraZoneUrl=(source:ExtraZoneSource)=>`${import.meta.env.BASE_URL}data/zones/${source.private?'private':'extra'}/${source.file}`;

const insideRing=(point:Location,ring:number[][])=>{let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,yi]=ring[i],[xj,yj]=ring[j];if(((yi>point.lat)!==(yj>point.lat))&&(point.lng<(xj-xi)*(point.lat-yi)/(yj-yi)+xi))inside=!inside}return inside};
const insidePolygon=(point:Location,polygon:number[][][])=>insideRing(point,polygon[0])&&!polygon.slice(1).some(ring=>insideRing(point,ring));
const contains=(point:Location,geometry:any)=>geometry?.type==='Polygon'?insidePolygon(point,geometry.coordinates):geometry?.type==='MultiPolygon'?geometry.coordinates.some((polygon:number[][][])=>insidePolygon(point,polygon)):false;
const cache=new Map<string,Promise<any>>();
const load=(url:string)=>{let pending=cache.get(url);if(!pending){pending=fetch(url).then(r=>{if(!r.ok)throw new Error(`Zone file unavailable: ${r.status}`);return r.json()}).catch(error=>{cache.delete(url);throw error});cache.set(url,pending)}return pending};

const severityFor=(type:string):ZoneDetail['severity']=>{const t=type.toLowerCase();if(/prohibit|forbid|no.?fly|danger|restricted|verbot|sperr/.test(t))return'blocked';if(/authori[sz]|permission|approval|control|ctr|tma|atz|airport|aerodrome/.test(t))return'authorization';if(/condition|limit/.test(t))return'conditional';return'warning'};
export async function extraCountryZones(point:Location,code:string,lang='en'):Promise<ZoneInfo|undefined>{
 const source=EXTRA_ZONE_SOURCES.find(item=>(item.codes??[item.code]).includes(code));if(!source)return undefined;
 const data=await load(extraZoneUrl(source));
 const zones:ZoneDetail[]=(data.features??[]).filter((feature:any)=>contains(point,feature.geometry)).map((feature:any,index:number)=>{
  const p=feature.properties??{},type=String(p.type??source.kind);
  return{id:String(p.id??`${code}-${index}`),name:String(p.name??`${source.name} zone`),type,severity:severityFor(`${type} ${p.restriction??''}`),explanation:zoneExplanation(`${type} ${p.name??''} ${source.kind}`,p.reason??p.message,lang),message:p.message?String(p.message):undefined,lower:p.lower?String(p.lower):undefined,upper:p.upper?String(p.upper):undefined,pilotAction:'Review the official source, applicable conditions and legal references before flying.',authority:source.source,source:source.source,sourceUrl:source.url,updated:source.updated} as ZoneDetail;
 });
 return{countryCode:code,countryName:source.name,sourceName:source.source,sourceUrl:source.url,status:zones.length?'loaded':'none',zones,checkedAt:new Date().toISOString(),warning:`${source.kind} from ${source.source} (${source.licence}). ${source.kind==='Drone zones'?'':'This layer is partial and does not replace the national aviation authority map. '}This is planning information, not legal clearance. Temporary restrictions and NOTAMs are not included.`} as ZoneInfo;
}
