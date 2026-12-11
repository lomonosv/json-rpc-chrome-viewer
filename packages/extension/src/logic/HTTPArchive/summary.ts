import { IRequest, JSONValue } from './IRequest';

export enum Slowness {
  Normal = 'normal',
  Slow = 'slow',
  VerySlow = 'verySlow'
}

const slowCallMs = 1000;
const verySlowCallMs = 3000;

export const getSlowness = (request: IRequest): Slowness => {
  if (request.isWebSocket || request.isPending) {
    return Slowness.Normal;
  }

  if (request.time >= verySlowCallMs) {
    return Slowness.VerySlow;
  }

  return request.time >= slowCallMs ? Slowness.Slow : Slowness.Normal;
};

export enum StatusTone {
  Success = 'success',
  Redirect = 'redirect',
  ClientError = 'clientError',
  ServerError = 'serverError'
}

// 0 (network failure, aborted fetch) reads as a server error.
export const getStatusTone = (status: number): StatusTone => {
  if (status >= 200 && status < 300) {
    return StatusTone.Success;
  }

  if (status >= 300 && status < 400) {
    return StatusTone.Redirect;
  }

  return status >= 400 && status < 500 ? StatusTone.ClientError : StatusTone.ServerError;
};

export interface IRequestError {
  code: string;
  message: string;
}

export const getRequestError = (request: IRequest): IRequestError => {
  const error: JSONValue = request.isWebSocket ? request.websocketJSON?.error : request.responseJSON?.error;

  if (error === undefined || error === null) {
    return null;
  }

  if (typeof error !== 'object' || Array.isArray(error)) {
    return { code: '', message: JSON.stringify(error) };
  }

  const { code, message } = error;
  const isPrintable = (value: JSONValue) => typeof value === 'number' || (typeof value === 'string' && value !== '');

  return {
    code: isPrintable(code) ? String(code) : '',
    message: isPrintable(message) ? String(message) : JSON.stringify(error)
  };
};

const httpStatusTexts: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  408: 'Request Timeout',
  413: 'Payload Too Large',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  501: 'Not Implemented',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout'
};

/**
 * The transport failed, whatever the body says: a 4xx/5xx, or a status of 0
 * with nothing parsed (a rejected or aborted fetch). Status 0 alone is not
 * enough - a server-log call that did not report its status arrives as 0 with
 * a perfectly good result.
 */
export const isHttpFailure = (request: IRequest): boolean => {
  if (request.isWebSocket || request.isPending) {
    return false;
  }

  const status = request.response?.status ?? 0;

  return status >= 400 || (status === 0 && !request.responseJSON);
};

const getPageTitle = (raw: string): string => {
  const title = /<title[^>]*>([^<]*)<\/title>/i.exec(raw || '')?.[1]?.trim();

  return title && title.length <= 80 ? title : '';
};

/**
 * Why a call failed, at either level: its JSON-RPC error first, since that is
 * the more specific of the two, else the HTTP failure. Every place that colours
 * or counts a call as failed reads this, so a 502 HTML page and a -32602
 * cannot be told apart in one view and not in another.
 */
export const getCallFailure = (request: IRequest): IRequestError => {
  const error = getRequestError(request);

  if (error || !isHttpFailure(request)) {
    return error;
  }

  const status = Math.ceil(request.response.status);

  return {
    code: status ? `HTTP ${status}` : 'Network',
    message: status ? httpStatusTexts[status] || getPageTitle(request.rawResponse) || 'Request failed' : 'No response'
  };
};

// Beside a status pill the HTTP code would say the same thing twice.
export const isHttpFailureCode = (code: string): boolean => code.startsWith('HTTP ') || code === 'Network';

export const getErrorSummary = (request: IRequest): string => {
  const error = getCallFailure(request);

  return error ? [error.code, error.message].filter(Boolean).join(' ') : '';
};

export const formatSize = (bytes: number): string => {
  if (bytes < 1000) {
    return `${Math.round(bytes)} B`;
  }

  if (bytes < 1000 * 1000) {
    return `${(bytes / 1000).toFixed(1)} kB`;
  }

  return `${(bytes / (1000 * 1000)).toFixed(1)} MB`;
};

export const formatDuration = (ms: number): string => {
  if (ms < 1000) {
    return `${Math.round(ms)} ms`;
  }

  if (ms < 60 * 1000) {
    return `${(ms / 1000).toFixed(1)} s`;
  }

  return `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s`;
};

export interface IListSummary {
  count: number;
  errors: number;
  slow: number;
  size: number;
}

export const getListSummary = (requests: IRequest[]): IListSummary =>
  requests.reduce(
    (acc, request) => ({
      count: acc.count + 1,
      // Not `isError`: websocket frames never set it, but an error frame is
      // one - and neither does a 502, whose HTML body holds no JSON-RPC error.
      errors: acc.errors + (getCallFailure(request) ? 1 : 0),
      slow: acc.slow + (getSlowness(request) === Slowness.Normal ? 0 : 1),
      size: acc.size + (request.isWebSocket || request.isPending ? 0 : request.response?.content?.size || 0)
    }),
    {
      count: 0,
      errors: 0,
      slow: 0,
      size: 0
    }
  );
