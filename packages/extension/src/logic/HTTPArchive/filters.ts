import { v4 as uuid } from 'uuid';
import { IRequest, IRequestTimings, JSONValue } from '~/logic/HTTPArchive/IRequest';
import { SearchScope } from '~/logic/HTTPArchive/SearchScope';
import {
  IInterceptedRequestPayload,
  IObservedRequestPayload,
  IPendingRequestPayload
} from '~/logic/Interceptor/IInterceptorRule';
import type { IServerRpcCall } from '~/logic/HTTPArchive/serverLog';
import { getInspectedOrigin } from './inspectedOrigin';

const jsonRPCRegex = /jsonrpc\\?["']?\s*:\s*\\?["']?2\.0\\?["']?/;

export const isJsonRpcRequest = (request: chrome.devtools.network.Request) =>
  request.request &&
  request.request.postData &&
  request.request.postData.mimeType &&
  request.request.postData.mimeType.match(/application\/json/) &&
  request.request.postData.text &&
  request.request.postData.text.match(jsonRPCRegex);

export const isJsonRpcMessage = (message: unknown): message is string =>
  typeof message === 'string' && jsonRPCRegex.test(message);

const parse = (message: string) => {
  try {
    return JSON.parse(message);
  } catch (e) {
    return null;
  }
};

export const parseJsonRpcMessage = (message: string) => {
  const sockJSJsonParserRegex = /[^"]*"(.+)"[^"]*/;
  const json = parse(message);

  if (!json || message.startsWith('[')) {
    // SockJS message format
    return parse(message.replace(sockJSJsonParserRegex, '$1').replaceAll('\\', ''));
  }

  return json;
};

export const getRequestLabel = (request: IRequest): string =>
  String(
    (request.isWebSocket
      ? request.websocketJSON.method ||
        request.websocketJSON.id ||
        request.websocketJSON.error?.message ||
        `${request.websocketMessageType} message`
      : request.requestJSON?.method) ?? ''
  );

const includes = (text: string, filter: string, isCaseSensitive: boolean): boolean =>
  isCaseSensitive ? text.includes(filter) : text.toLowerCase().includes(filter.toLowerCase());

const stringify = (value: JSONValue): string => {
  if (value === undefined || value === null) {
    return '';
  }

  try {
    return typeof value === 'string' ? value : JSON.stringify(value);
  } catch (e) {
    return '';
  }
};

const searchTextCache = new WeakMap<IRequest, { request: string; response: string }>();

const getSearchText = (request: IRequest): { request: string; response: string } => {
  const cached = searchTextCache.get(request);

  if (cached) {
    return cached;
  }

  const requestJSON = request.isWebSocket ? request.websocketJSON : request.requestJSON;
  const responseJSON = request.isWebSocket ? request.websocketJSON : request.responseJSON;

  const text = {
    request: [requestJSON?.method, stringify(requestJSON?.params as JSONValue)].filter(Boolean).join(' '),
    response: responseJSON
      ? [stringify(responseJSON.result), stringify(responseJSON.error)].filter(Boolean).join(' ')
      : (request.rawResponse ?? '')
  };

  searchTextCache.set(request, text);

  return text;
};

const matchesLabel = (request: IRequest, filter: string, isCaseSensitive: boolean): boolean => {
  const label = request.isWebSocket
    ? request.websocketJSON.method ||
      request.websocketJSON.id ||
      request.websocketJSON.error?.message ||
      `${request.websocketMessageType} message`
    : request.requestJSON?.method;

  return isCaseSensitive ? !!label?.includes?.(filter) : !!label?.toLowerCase?.().includes(filter.toLowerCase());
};

export const matchesFilter = (
  request: IRequest,
  filter: string,
  scope: SearchScope,
  isCaseSensitive: boolean
): boolean => {
  if (scope === SearchScope.Method) {
    return matchesLabel(request, filter, isCaseSensitive);
  }

  const searchText = getSearchText(request);

  if (scope === SearchScope.Request) {
    return includes(searchText.request, filter, isCaseSensitive);
  }

  if (scope === SearchScope.Response) {
    return includes(searchText.response, filter, isCaseSensitive);
  }

  return (
    matchesLabel(request, filter, isCaseSensitive) ||
    includes(searchText.request, filter, isCaseSensitive) ||
    includes(searchText.response, filter, isCaseSensitive)
  );
};

export const getPreparedMessage = (
  type: 'income' | 'outcome',
  url: string,
  json: JSONValue & { method: string; id: string }
): IRequest => ({
  uuid: uuid(),
  startTime: Date.now(),
  isCors: false,
  isError: false,
  isWarning: false,
  isWebSocket: true,
  websocketMessageType: type,
  websocketJSON: json,
  request: {
    url
  },
  response: {
    status: 200,
    content: {
      size: 0
    }
  },
  time: 0,
  rawRequest: '',
  rawResponse: ''
});

/**
 * Whether a call left the origin that made it - what the CORS tag marks. Origins
 * are compared whole (scheme, host and port), so `api.example.com` called from
 * `example.com`, or `:8080` from `:3000`, is cross-origin. An unknown or opaque
 * (`"null"`) origin answers `false`: a tag is a claim, and a guess is not one.
 */
export const isCrossOrigin = (url: string, origin: string | null | undefined): boolean => {
  if (!origin || origin === 'null') {
    return false;
  }

  try {
    return new URL(url, origin).origin !== new URL(origin).origin;
  } catch {
    return false;
  }
};

const getHeaderValue = (headers: { name: string; value: string }[] | undefined, name: string): string | undefined =>
  headers?.find((header) => header.name.toLowerCase() === name)?.value;

export const getUrlOrigin = (url: string | undefined): string | null => {
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
};

/**
 * The origin a browser call was made from. Chrome sends `Origin` on every POST
 * and every CORS request, and it names the calling frame, iframes included -
 * so it comes first. `"null"` is skipped rather than trusted: a `no-referrer`
 * policy sends it on a same-origin POST too. Then the `Referer`'s origin, then
 * the inspected page's.
 */
const getRequestOrigin = async (headers: { name: string; value: string }[]): Promise<string | null> => {
  const origin = getHeaderValue(headers, 'origin');

  if (origin && origin !== 'null') {
    return origin;
  }

  return getUrlOrigin(getHeaderValue(headers, 'referer')) ?? getInspectedOrigin();
};

export const getPreparedPendingRequest = (payload: IPendingRequestPayload, pageOrigin?: string): IRequest => {
  const requestJSON = {
    id: payload.id as unknown as string,
    jsonrpc: '2.0',
    method: payload.method,
    params: payload.params as JSONValue
  };

  return {
    uuid: uuid(),
    startTime: payload.startTime,
    isCors: isCrossOrigin(payload.url, pageOrigin),
    isError: false,
    isWarning: false,
    isWebSocket: false,
    isPending: true,
    callId: payload.callId,
    request: {
      url: payload.url
    },
    response: {
      status: 0,
      content: {
        size: 0
      }
    },
    time: 0,
    requestJSON,
    rawRequest: JSON.stringify(requestJSON),
    rawResponse: ''
  };
};

interface IPreparedRequestBase {
  startTime: number;
  time: number;
  timings: IRequestTimings;
  isCors: boolean;
  isIntercepted?: boolean;
  isServerSide?: boolean;
  callId?: string;
  request: IRequest['request'];
  response: IRequest['response'];
}

const getPreparedJsonRpcRequests = (
  base: IPreparedRequestBase,
  rawRequest: string,
  rawResponse: string
): IRequest[] => {
  const requestJSON = parse(rawRequest);

  if (!requestJSON) {
    return [];
  }

  const responseJSON = parse(rawResponse);
  const isBatch = Array.isArray(requestJSON) && Array.isArray(responseJSON);

  const build = (request, response): IRequest => ({
    ...base,
    uuid: uuid(),
    isError: !!response?.error,
    isWarning: !response,
    isWebSocket: false,
    requestJSON: request,
    rawRequest,
    responseJSON: response,
    rawResponse
  });

  if (!isBatch) {
    return [build(requestJSON, responseJSON)];
  }

  const responseJSONIndex = responseJSON.reduce((acc, item) => {
    acc[item?.id] = item;
    return acc;
  }, {});

  return requestJSON.map((item) => build(item, responseJSONIndex[item?.id]));
};

export const getPreparedInterceptedRequest = (payload: IInterceptedRequestPayload, pageOrigin?: string): IRequest[] =>
  getPreparedJsonRpcRequests(
    {
      startTime: payload.startTime,
      time: payload.time,
      timings: null,
      isCors: isCrossOrigin(payload.url, pageOrigin),
      isIntercepted: true,
      request: {
        url: payload.url,
        method: payload.method,
        headers: payload.headers,
        postData: {
          text: payload.rawRequest
        }
      },
      response: {
        status: payload.status,
        content: {
          size: payload.rawResponse?.length || 0
        }
      }
    },
    payload.rawRequest,
    payload.rawResponse
  );

export const getPreparedObservedRequest = (payload: IObservedRequestPayload, pageOrigin?: string): IRequest[] =>
  getPreparedJsonRpcRequests(
    {
      callId: payload.callId,
      startTime: payload.startTime,
      time: payload.time,
      timings: payload.timings || null,
      isCors: isCrossOrigin(payload.url, pageOrigin),
      request: {
        url: payload.url,
        method: payload.method,
        headers: payload.headers,
        postData: {
          text: payload.rawRequest
        }
      },
      response: {
        status: payload.status,
        content: {
          size: payload.rawResponse?.length || 0
        }
      }
    },
    payload.rawRequest,
    payload.rawResponse
  );

/**
 * A server-side call has no HAR entry, so `timings` is null and the row draws a
 * flat bar from the duration the server measured — the same fallback an
 * intercepted row takes. `headers` is an empty list rather than absent because
 * `EditRequestModal` filters it unguarded.
 */
export const getPreparedServerRequests = (call: IServerRpcCall): IRequest[] =>
  getPreparedJsonRpcRequests(
    {
      startTime: call.startTime,
      time: call.time,
      timings: null,
      isCors: false,
      isServerSide: true,
      request: {
        url: call.url,
        method: 'POST',
        headers: [],
        postData: {
          text: call.rawRequest
        }
      },
      response: {
        status: call.status,
        content: {
          size: call.rawResponse.length
        }
      }
    },
    call.rawRequest,
    call.rawResponse
  );

const getPreparedTimings = (request: chrome.devtools.network.Request): IRequestTimings => {
  const timings = request.timings as IRequestTimings & { _blocked_queueing?: number };

  if (!timings) {
    return null;
  }

  const { _blocked_queueing: queueing } = timings;

  return {
    blocked: timings.blocked,
    queueing,
    dns: timings.dns,
    connect: timings.connect,
    ssl: timings.ssl,
    send: timings.send,
    wait: timings.wait,
    receive: timings.receive
  };
};

export const getPreparedHttpRequest = async (
  request: chrome.devtools.network.Request,
  responseContent?: string
): Promise<IRequest[]> =>
  new Promise((resolve) => {
    request.getContent(async (body) => {
      const origin = await getRequestOrigin(request.request.headers);
      // Guarded against NaN, which would corrupt both the sort order and the bar geometry.
      const startedAt = Date.parse(request.startedDateTime);

      resolve(
        getPreparedJsonRpcRequests(
          {
            startTime: Number.isNaN(startedAt) ? Date.now() : startedAt,
            time: request.time,
            timings: getPreparedTimings(request),
            isCors: isCrossOrigin(request.request.url, origin),
            request: {
              url: request.request.url,
              method: request.request.method,
              headers: request.request.headers,
              postData: {
                text: request.request.postData.text
              }
            },
            response: {
              status: request.response.status,
              content: {
                size: request.response.content.size
              }
            }
          },
          request.request.postData.text,
          responseContent || body
        )
      );
    });
  });
