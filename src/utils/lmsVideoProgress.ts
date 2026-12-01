import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'lms_video_progress_v1';

export type VideoProgress = {
  materialId: string;
  maxWatchedTime: number;
  duration: number;
  completed: boolean;
  viewCounted: boolean;
  lastPositionSeconds?:number;
  watchedSeconds?:number;
};

export async function getVideoProgressMap(): Promise<Record<string, VideoProgress>> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, VideoProgress>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function getVideoProgress(materialId: string): Promise<VideoProgress | null> {
  if(materialId.startsWith('media:')){try{const raw=await AsyncStorage.getItem('lms_secure_media_progress:'+materialId);return raw?JSON.parse(raw) as VideoProgress:null;}catch{return null;}}
  const map = await getVideoProgressMap();
  return map[materialId] ?? null;
}

let writeChain:Promise<void>=Promise.resolve();
export function upsertVideoProgress(progress: VideoProgress): Promise<void> {
  writeChain=writeChain.catch(()=>{}).then(async()=>{
    if(progress.materialId.startsWith('media:')){await AsyncStorage.setItem('lms_secure_media_progress:'+progress.materialId,JSON.stringify(progress));return;}
    const map=await getVideoProgressMap();map[progress.materialId]=progress;await AsyncStorage.setItem(STORAGE_KEY,JSON.stringify(map));
  });return writeChain;
}
