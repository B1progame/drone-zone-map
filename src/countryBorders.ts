// Point-in-polygon country lookup against real borders (Natural Earth, public domain).
// Replaces guessing the country from hand-drawn bounding boxes and place-name text.
type Ring=number[];
type Unit={c:string;n:string;p:Ring[][];box:[number,number,number,number][]};
let units:Unit[]|undefined;
let loading:Promise<Unit[]|undefined>|undefined;

function boxOf(ring:Ring):[number,number,number,number]{
 let w=Infinity,s=Infinity,e=-Infinity,n=-Infinity;
 for(let i=0;i<ring.length;i+=2){const x=ring[i],y=ring[i+1];if(x<w)w=x;if(x>e)e=x;if(y<s)s=y;if(y>n)n=y}
 return[w,s,e,n];
}
function inRing(ring:Ring,x:number,y:number){
 let inside=false;
 for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
  const xi=ring[i],yi=ring[i+1],xj=ring[j],yj=ring[j+1];
  if((yi>y)!==(yj>y)&&x<((xj-xi)*(y-yi))/(yj-yi)+xi)inside=!inside;
 }
 return inside;
}
export function loadCountryBorders(){
 loading??=fetch(`${import.meta.env.BASE_URL}data/geo/country-borders.json`)
  .then(response=>response.ok?response.json():undefined)
  .then(data=>{
   if(!data?.units)return undefined;
   units=(data.units as {c:string;n:string;p:Ring[][]}[]).map(unit=>({...unit,box:unit.p.map(polygon=>boxOf(polygon[0]))}));
   return units;
  })
  .catch(()=>undefined);
 return loading;
}
/** Returns the ISO 3166-1 alpha-2 code of the land unit containing the point, or undefined (open water / data unavailable). */
export function borderCountryAt(lat:number,lng:number):string|undefined{
 if(!units)return undefined;
 for(const unit of units){
  for(let index=0;index<unit.p.length;index++){
   const [w,s,e,n]=unit.box[index];
   if(lng<w||lng>e||lat<s||lat>n)continue;
   const [outer,...holes]=unit.p[index];
   if(inRing(outer,lng,lat)&&!holes.some(hole=>inRing(hole,lng,lat)))return unit.c;
  }
 }
 return undefined;
}
