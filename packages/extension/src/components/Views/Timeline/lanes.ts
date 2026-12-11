import { IRequest } from '~/logic/HTTPArchive/IRequest';
import { IListRow, IServerGroup } from '~/logic/HTTPArchive/IListRow';
import { getRequestLabel } from '~/logic/HTTPArchive/filters';

export interface ILane {
  key: string;
  label: string;
  calls: IRequest[];
  isWebSocket: boolean;
  isServer: boolean;
}

export type ITimelineSection =
  | { kind: 'group'; group: IServerGroup; lanes: ILane[] }
  | { kind: 'title'; key: string; label: string; lanes: ILane[] };

// One lane per method, in order of first appearance.
const toLanes = (calls: IRequest[], prefix: string): ILane[] => {
  const lanes = new Map<string, ILane>();

  calls.forEach((call) => {
    const label = getRequestLabel(call);
    const key = `${prefix}:${label}`;
    const lane = lanes.get(key);

    if (lane) {
      lane.calls.push(call);
      return;
    }

    lanes.set(key, { key, label, calls: [call], isWebSocket: call.isWebSocket, isServer: !!call.isServerSide });
  });

  return [...lanes.values()];
};

/**
 * Lanes built from the same rows the list renders, so filters, the include
 * toggles and collapsed server groups mean the same thing here.
 */
export const getSections = (rows: IListRow[]): ITimelineSection[] => {
  const requests = rows.flatMap((row) => (row.kind === 'request' ? [row.request] : []));
  const groups = rows.flatMap((row) => (row.kind === 'group' ? [row.group] : []));
  const sections: ITimelineSection[] = groups.map((group) => ({
    kind: 'group',
    group,
    lanes: toLanes(
      requests.filter((request) => request.serverGroupId === group.id),
      group.id
    )
  }));
  const http = requests.filter((request) => !request.isServerSide && !request.isWebSocket);
  const websocket = requests.filter((request) => request.isWebSocket);

  if (http.length) {
    sections.push({ kind: 'title', key: 'http', label: 'Browser · HTTP', lanes: toLanes(http, 'http') });
  }

  if (websocket.length) {
    sections.push({ kind: 'title', key: 'ws', label: 'Browser · WebSocket', lanes: toLanes(websocket, 'ws') });
  }

  return sections;
};

const niceSteps = [1, 2, 5, 10, 20, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000, 15000, 30000, 60000, 120000];

// `maxTicks` comes from the ruler's measured width, so labels never collide.
export const getTicks = (from: number, to: number, origin: number, maxTicks = 8): { at: number; label: string }[] => {
  const span = Math.max(to - from, 1);
  const step = niceSteps.find((candidate) => span / candidate <= maxTicks) ?? 300000;
  const ticks: { at: number; label: string }[] = [];
  const first = Math.ceil((from - origin) / step) * step;

  for (let offset = first; origin + offset <= to; offset += step) {
    const label = step >= 1000 ? `${(offset / 1000).toFixed(step % 1000 ? 1 : 0)} s` : `${offset} ms`;

    ticks.push({ at: origin + offset, label });
  }

  return ticks;
};
