import { IRequest } from '~/logic/HTTPArchive/IRequest';
import { Slowness, getRequestError, getSlowness } from '~/logic/HTTPArchive/summary';

// One colour per meaning, as everywhere in the panel: red error, blue server
// and in-flight, green websocket and success, amber slow and mock.
export enum CallTone {
  Error = 'toneError',
  Pending = 'tonePending',
  Server = 'toneServer',
  Mock = 'toneMock',
  Websocket = 'toneWebsocket',
  Slow = 'toneSlow',
  Ok = 'toneOk'
}

export const getCallTone = (item: IRequest): CallTone => {
  if (getRequestError(item)) return CallTone.Error;
  if (item.isPending) return CallTone.Pending;
  if (item.isServerSide) return CallTone.Server;
  if (item.isIntercepted) return CallTone.Mock;
  if (item.isWebSocket) return CallTone.Websocket;

  return getSlowness(item) === Slowness.Normal ? CallTone.Ok : CallTone.Slow;
};
