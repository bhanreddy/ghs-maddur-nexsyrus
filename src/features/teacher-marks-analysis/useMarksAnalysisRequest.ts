import { useEffect, useState } from 'react';

type RequestState<T> = { key: string; data?: T; failed?: boolean };

/** Only expose results for the active identity and filter selection. */
export function useMarksAnalysisRequest<T>(key: string, load: () => Promise<T> | undefined, focused: boolean) {
  const [result, setResult] = useState<RequestState<T>>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!key || !focused) return;
    let active = true;
    setResult((current) => current?.key === key && current.data !== undefined ? current : { key });
    load()?.then((data) => {
      if (active) setResult({ key, data });
    }).catch(() => {
      if (active) setResult({ key, failed: true });
    });
    return () => { active = false; };
  }, [key, load, focused, attempt]);

  const current = result?.key === key ? result : undefined;
  return {
    data: current?.data,
    failed: current?.failed === true,
    loading: Boolean(key) && current?.data === undefined && !current?.failed,
    retry: () => setAttempt((value) => value + 1),
  };
}
