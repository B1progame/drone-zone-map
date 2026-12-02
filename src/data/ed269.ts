// ANAC publishes its ED-269 file at https://dnt.anac.pt/index.php?action=download-json-ed269 without CORS headers,
// so browsers cannot read it directly. Aeris ships a dated snapshot (ANAC version 28 Sep 2026) and the file name
// is versioned: refresh public/data/zones/PT.ed269.json from that URL to update.
export function latestPortugalEd269Url(){
 return Promise.resolve(`${import.meta.env.BASE_URL}data/zones/PT.ed269.json`);
}

function circleGeometry(center:number[],radiusMetres:number,segments=96){
 const earthRadius=6371008.8,longitude=center[0]*Math.PI/180,latitude=center[1]*Math.PI/180;
 const angularDistance=radiusMetres/earthRadius,ring:number[][]=[];
 for(let index=0;index<segments;index++){
  const bearing=2*Math.PI*index/segments;
  const targetLatitude=Math.asin(Math.sin(latitude)*Math.cos(angularDistance)+Math.cos(latitude)*Math.sin(angularDistance)*Math.cos(bearing));
  const targetLongitude=longitude+Math.atan2(Math.sin(bearing)*Math.sin(angularDistance)*Math.cos(latitude),Math.cos(angularDistance)-Math.sin(latitude)*Math.sin(targetLatitude));
  ring.push([((targetLongitude*180/Math.PI+540)%360)-180,targetLatitude*180/Math.PI]);
 }
 ring.push(ring[0]);
 return{type:'Polygon',coordinates:[ring]};
}

export function normalizeEd269(payload:any){
 if(Array.isArray(payload))payload={features:payload};
 if(!payload||typeof payload!=='object')throw new Error('Invalid zone payload');
 const features:any[]=[];
 for(const [zoneIndex,zone] of (payload.features??[]).entries()){
  const volumes=Array.isArray(zone.geometry)?zone.geometry:[zone.geometry];
  for(const [volumeIndex,volume] of volumes.entries()){
   const projection=volume?.horizontalProjection;
   if(!projection)throw new Error('Zone volume has no boundary.');
   if(projection.type==='Circle'&&(!Array.isArray(projection.center)||projection.center.length<2||!projection.center.slice(0,2).every(Number.isFinite)||!Number.isFinite(Number(projection.radius))||Number(projection.radius)<=0))throw new Error('Invalid circular zone.');
   const geometry=projection.type==='Circle'
    ?circleGeometry(projection.center,Number(projection.radius))
    :projection.type==='Polygon'||projection.type==='MultiPolygon'?projection:undefined;
   if(!geometry)throw new Error('Unsupported zone boundary type.');
   const authority=(zone.zoneAuthority??[])[0]??{};
   const {geometry:_zoneGeometry,...zoneProperties}=zone;
   const {horizontalProjection:_projection,...volumeProperties}=volume;
   features.push({
    type:'Feature',
    id:`${zone.identifier??`zone-${zoneIndex}`}-${volumeIndex}`,
    properties:{...zoneProperties,...volumeProperties,sourceGeometryType:projection.type,circleCenter:projection.center,circleRadiusMetres:projection.radius,authorityName:authority.name,authorityService:authority.service,authorityEmail:authority.email,authorityPhone:authority.phone},
    geometry
   });
  }
 }
 return{type:'FeatureCollection' as const,features,title:payload.title,description:payload.description};
}
