import { useEffect, useState } from 'react';
import { useGameApi } from './client.js';

/** The JSON of `analytics.json`, from when it is needed. An older server does not give it. */
export function useAnalytics(isNeeded: boolean): unknown {
  const api = useGameApi();
  const [analytics, setAnalytics] = useState<unknown>(null);
  useEffect(() => {
    if (!isNeeded) return;
    let current = true;
    api.readAnalytics().then(
      (json) => {
        if (current) setAnalytics(json);
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [api, isNeeded]);
  return analytics;
}
