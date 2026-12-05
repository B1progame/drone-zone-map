import limits from './data/heightLimits.json';
export type HeightLimit={m:number;u:string;s:string;a?:string;k?:number};
const table=limits as Record<string,HeightLimit>;
export function heightLimit(code?:string):HeightLimit|undefined{return code?table[code.toUpperCase()]:undefined}
