import {validateManifest,type ModelManifest} from './modelPolicy';
/** Implement hashing/extraction on a native worker. Never move model bytes through React state. */
export interface ModelFiles {
  freeBytes():Promise<number>;
  verifiedHash(path:string):Promise<{bytes:number;sha256:string}|null>;
  download(url:string,path:string,onProgress:(bytes:number)=>void,signal:AbortSignal):Promise<void>;
  activateAtomically(staging:string,version:string):Promise<void>;
  removeStaging(staging:string):Promise<void>;
}
export function createModelInstaller(files:ModelFiles,trustedOrigins:string[]) {
  let running=false;
  return {
    async install(manifest:ModelManifest,onProgress:(completed:number,total:number)=>void,signal:AbortSignal) {
      if(running)throw new Error('A model installation is already running');
      running=true;let staging:string|null=null;
      try {
        if(!/^[a-zA-Z0-9_-]+$/.test(manifest.id)||!/^[a-zA-Z0-9_.-]+$/.test(manifest.version)||manifest.version.includes('..'))throw new Error('Unsafe model identity');
        const blockers=validateManifest(manifest,trustedOrigins,await files.freeBytes());
        if(blockers.length)throw new Error(blockers.join(', '));
        staging=`${manifest.id}-${manifest.version}.staging`;
        const total=manifest.files.reduce((n,f)=>n+f.bytes,0);let completed=0;
        for(const file of manifest.files) {
          if(signal.aborted)throw new Error('Model installation cancelled');
          const path=`${staging}/${file.path}`,before=await files.verifiedHash(path);
          // Complete, checksum-verified files survive interruptions. Partial files are resumed by native download.
          if(before?.bytes!==file.bytes||before.sha256!==file.sha256) {
            await files.download(file.url,path,bytes=>onProgress(completed+Math.min(file.bytes,Math.max(0,bytes)),total),signal);
          }
          const actual=await files.verifiedHash(path);
          if(actual?.bytes!==file.bytes||actual.sha256!==file.sha256) {
            await files.removeStaging(staging);throw new Error('Model checksum mismatch');
          }
          completed+=file.bytes;onProgress(completed,total);
        }
        if(signal.aborted)throw new Error('Model installation cancelled');
        await files.activateAtomically(staging,`${manifest.id}-${manifest.version}`);
      } finally {running=false;}
    },
  };
}
