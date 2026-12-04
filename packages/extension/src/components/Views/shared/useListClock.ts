import { useEffect, useMemo, useState } from 'react';
import { IRequest } from '~/logic/HTTPArchive/IRequest';
import { ITimeline, getTimeline } from '~/components/RequestList/timeline';

const pendingTickIntervalMs = 100;

/**
 * The same clock RequestList keeps: one timeline for the whole list, ticking
 * only while a call is in flight, since an in-flight call ends `now`.
 */
const useListClock = (requests: IRequest[]): { now: number; timeline: ITimeline } => {
  const [now, setNow] = useState<number>(() => Date.now());
  const hasPending = useMemo(() => requests.some((request) => request.isPending), [requests]);

  useEffect(() => {
    if (!hasPending) {
      return undefined;
    }

    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), pendingTickIntervalMs);

    return () => clearInterval(interval);
  }, [hasPending]);

  const timeline = useMemo(() => getTimeline(requests, now), [requests, now]);

  return { now, timeline };
};

export default useListClock;
