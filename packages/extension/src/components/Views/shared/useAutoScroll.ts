import { RefObject, useEffect, useRef } from 'react';
import { useRequestContext } from '~/logic/HTTPArchive/HttpArchiveContext';
import { useSettingsContext } from '~/logic/SettingsContext/SettingsContext';

/**
 * Follows new traffic to the bottom, like the table. It keys on the number of
 * calls that exist rather than on the visible list, so opening or closing a
 * server group - which changes what is visible, not what arrived - never
 * scrolls.
 */
const useAutoScroll = (ref: RefObject<HTMLElement>) => {
  const { requests, serverRequestsCount, selected } = useRequestContext();
  const { autoScroll } = useSettingsContext();
  const arrivedCount = requests.filter((request) => !request.isServerSide).length + serverRequestsCount;
  const lastCountRef = useRef(arrivedCount);

  useEffect(() => {
    const hasArrived = arrivedCount > lastCountRef.current;

    lastCountRef.current = arrivedCount;

    if (!hasArrived || !autoScroll || selected || !ref.current) {
      return;
    }

    const isReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    ref.current.scrollTo({ top: ref.current.scrollHeight, behavior: isReducedMotion ? 'auto' : 'smooth' });
  }, [arrivedCount, autoScroll]);
};

export default useAutoScroll;
