import type { Config } from './contracts';
import { normalize } from './text';
export function sourceDrills(source:string,indices:number[],config:Config,evidence:'recognized-text-observation'|'parent-marked'='recognized-text-observation') {
  const tokens=normalize(source,config);
  return [...new Set(indices)].filter(i=>Number.isInteger(i)&&i>=0&&i<tokens.length).slice(0,10).map(index=>{
    let first=index,last=index;
    while(first>0&&tokens[first-1].boundary!=='sentence')first--;
    while(last<tokens.length-1&&tokens[last].boundary!=='sentence')last++;
    return {index,word:source.slice(tokens[index].start,tokens[index].end),sentence:source.slice(tokens[first].start,tokens[last].end),
      evidence};
  });
}
