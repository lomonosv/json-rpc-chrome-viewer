import { useMemo } from 'react';
import copyToClipboard from 'copy-to-clipboard';
import { useRequestContext } from '~/logic/HTTPArchive/HttpArchiveContext';
import { useSettingsContext } from '~/logic/SettingsContext/SettingsContext';
import { useInterceptorContext } from '~/logic/Interceptor/InterceptorContext';
import { ListView, listViewDescriptions, listViewLabels } from '~/logic/SettingsContext/ListView';
import { getRequestLabel } from '~/logic/HTTPArchive/filters';
import { getRequestError } from '~/logic/HTTPArchive/summary';
import { IRequest } from '~/logic/HTTPArchive/IRequest';
import { PanelEvent, emitPanelEvent } from '~/logic/common/panelEvents';
import { isReplayable } from '../shared/CallActions';

export enum CommandSection {
  Jump = 'Jump to',
  View = 'List style',
  Filters = 'Show',
  Actions = 'Actions'
}

export interface ICommand {
  id: string;
  section: CommandSection;
  label: string;
  hint?: string;
  isMono?: boolean;
  isOn?: boolean;
  tone?: 'error';
  run: () => void;
}

const maxJumps = 40;

const useCommands = (): ICommand[] => {
  const { requests, selected, setSelected, clearSelection, clear } = useRequestContext();
  const settings = useSettingsContext();
  const { addRuleFromRequest, showInterceptor } = useInterceptorContext();

  return useMemo(() => {
    // The latest call per method, newest first: jumping lands on what just happened.
    const latest = new Map<string, { call: IRequest; count: number; errors: number }>();

    requests.forEach((request) => {
      const label = getRequestLabel(request);

      if (!label) return;

      const entry = latest.get(label);
      const isError = !!getRequestError(request);

      latest.set(label, {
        call: !entry || request.startTime >= entry.call.startTime ? request : entry.call,
        count: (entry?.count ?? 0) + 1,
        errors: (entry?.errors ?? 0) + (isError ? 1 : 0)
      });
    });

    const jumps: ICommand[] = [...latest.entries()]
      .sort(([, a], [, b]) => b.call.startTime - a.call.startTime)
      .slice(0, maxJumps)
      .map(([label, { call, count, errors }]) => ({
        id: `jump:${label}`,
        section: CommandSection.Jump,
        label,
        isMono: true,
        tone: errors ? 'error' : undefined,
        hint: [`${count} ${count === 1 ? 'call' : 'calls'}`, errors ? `${errors} failed` : '']
          .filter(Boolean)
          .join(' · '),
        run: () => setSelected(call)
      }));

    const views: ICommand[] = Object.values(ListView).map((view) => ({
      id: `view:${view}`,
      section: CommandSection.View,
      label: `${listViewLabels[view]} view`,
      hint: listViewDescriptions[view],
      isOn: settings.listView === view,
      run: () => settings.setListView(view)
    }));

    const toggle = (id: string, label: string, isOn: boolean, set: (value: boolean) => void): ICommand => ({
      id,
      section: CommandSection.Filters,
      label,
      isOn,
      hint: isOn ? 'On' : 'Off',
      run: () => set(!isOn)
    });

    const filters: ICommand[] = [
      toggle('filter:jsonRpc', 'JSON-RPC over HTTP', settings.includeJsonRpcLogs, settings.setIncludeJsonRpcLogs),
      toggle('filter:ws', 'WebSocket messages', settings.includeWebsocketLogs, settings.setIncludeWebsocketLogs),
      toggle('filter:server', 'Server-side calls', settings.includeServerLogs, settings.setIncludeServerLogs),
      toggle('filter:keep', 'Keep log across navigations', settings.preserveLog, settings.setPreserveLog)
    ];

    const actions: ICommand[] = [];

    if (selected) {
      const label = getRequestLabel(selected);

      if (isReplayable(selected)) {
        actions.push({
          id: 'action:mock',
          section: CommandSection.Actions,
          label: `Mock the response of ${label}`,
          hint: 'Adds an interceptor rule',
          run: () => addRuleFromRequest(selected)
        });
      }

      actions.push(
        {
          id: 'action:copy',
          section: CommandSection.Actions,
          label: `Copy method name ${label}`,
          run: () => copyToClipboard(label)
        },
        {
          id: 'action:close',
          section: CommandSection.Actions,
          label: 'Close the selected call',
          hint: 'Esc',
          run: clearSelection
        }
      );
    }

    actions.push(
      {
        id: 'action:interceptor',
        section: CommandSection.Actions,
        label: 'Open Response Interceptor',
        run: showInterceptor
      },
      {
        id: 'action:settings',
        section: CommandSection.Actions,
        label: 'Open Settings',
        run: () => emitPanelEvent(PanelEvent.OpenSettings)
      },
      {
        id: 'action:clear',
        section: CommandSection.Actions,
        label: 'Clear the list',
        run: clear
      }
    );

    return [...jumps, ...views, ...filters, ...actions];
  }, [requests, selected, settings, addRuleFromRequest, showInterceptor]);
};

export default useCommands;

// Subsequence match: "gbal" finds eth_getBalance. Lower is better; -1 is no match.
export const scoreCommand = (command: ICommand, query: string): number => {
  if (!query) return 0;

  const haystack = `${command.label} ${command.section}`.toLowerCase();
  const needle = query.toLowerCase().trim();
  const direct = haystack.indexOf(needle);

  if (direct !== -1) return direct;

  let position = -1;
  let gaps = 0;

  for (const character of needle) {
    const next = haystack.indexOf(character, position + 1);

    if (next === -1) return -1;

    gaps += next - position - 1;
    position = next;
  }

  return 100 + gaps;
};
