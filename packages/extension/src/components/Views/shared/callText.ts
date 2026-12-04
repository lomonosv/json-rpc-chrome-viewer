import { IRequest, JSONValue } from '~/logic/HTTPArchive/IRequest';
import { getRequestError } from '~/logic/HTTPArchive/summary';

const maxPreviewLength = 180;

export const getHost = (url: string): string => {
  try {
    return new URL(url).host;
  } catch (e) {
    return url;
  }
};

// One line of JSON for a preview; the full body is a click away.
export const previewJson = (value: JSONValue | undefined): string => {
  if (value === undefined) {
    return '';
  }

  let text: string;

  try {
    text = JSON.stringify(value);
  } catch (e) {
    text = String(value);
  }

  return text.length > maxPreviewLength ? `${text.slice(0, maxPreviewLength)}…` : text;
};

export const getParamsPreview = (request: IRequest): string =>
  previewJson(request.isWebSocket ? request.websocketJSON?.params : request.requestJSON?.params);

export enum ReplyKind {
  Result = 'result',
  Error = 'error',
  Pending = 'pending',
  None = 'none'
}

export interface IReply {
  kind: ReplyKind;
  text: string;
  code?: string;
}

export const getReply = (request: IRequest): IReply => {
  if (request.isPending) {
    return { kind: ReplyKind.Pending, text: 'Waiting for the response…' };
  }

  const error = getRequestError(request);

  if (error) {
    return { kind: ReplyKind.Error, text: error.message, code: error.code };
  }

  const result = request.isWebSocket ? request.websocketJSON?.result : request.responseJSON?.result;

  if (result !== undefined) {
    return { kind: ReplyKind.Result, text: previewJson(result) };
  }

  if (!request.isWebSocket && request.rawResponse) {
    return { kind: ReplyKind.Result, text: previewJson(request.rawResponse) };
  }

  return { kind: ReplyKind.None, text: '' };
};

export const formatOffset = (ms: number): string => `+${(Math.max(ms, 0) / 1000).toFixed(2)}s`;
