import { useMemo } from 'react';
import { useRequestContext } from '~/logic/HTTPArchive/HttpArchiveContext';
import { IRequest } from '~/logic/HTTPArchive/IRequest';
import { IInterceptorRule } from '~/logic/Interceptor/IInterceptorRule';
import { matchesRule } from '~/logic/Interceptor/rules';

const maxSuggestions = 8;

export interface ISuggestion {
  method: string;
  call: IRequest;
  count: number;
}

export interface IRuleReach {
  matched: number;
  mocked: number;
}

/**
 * What the captured session says about the rules: which methods have no rule
 * yet (one click mocks them from their real response), and how many captured
 * calls each rule covers. Only browser HTTP calls count - the interceptor
 * patches the page's fetch, so websocket frames and server calls are out of
 * its reach (see isReplayable).
 */
const useCapturedCalls = (rules: IInterceptorRule[]) => {
  const { requests } = useRequestContext();

  return useMemo(() => {
    const calls = requests.filter(
      (request) => !request.isWebSocket && !request.isServerSide && !request.isPending && request.requestJSON?.method
    );
    const latest = new Map<string, ISuggestion>();

    calls.forEach((call) => {
      const method = call.requestJSON.method;
      const entry = latest.get(method);

      latest.set(method, {
        method,
        call: !entry || call.startTime >= entry.call.startTime ? call : entry.call,
        count: (entry?.count ?? 0) + 1
      });
    });

    const suggestions = [...latest.values()]
      .filter(
        ({ call }) =>
          !call.isIntercepted && !rules.some((rule) => matchesRule(rule, call.requestJSON.method, call.request.url))
      )
      .sort((a, b) => b.call.startTime - a.call.startTime)
      .slice(0, maxSuggestions);

    const getReach = (rule: IInterceptorRule): IRuleReach => {
      const matched = calls.filter((call) => matchesRule(rule, call.requestJSON.method, call.request.url));

      return { matched: matched.length, mocked: matched.filter((call) => call.isIntercepted).length };
    };

    return { suggestions, getReach };
  }, [requests, rules]);
};

export default useCapturedCalls;
