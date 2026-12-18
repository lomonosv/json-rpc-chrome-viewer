import React, { useEffect, useRef, useState } from 'react';
import cn from 'classnames';
import Button from '~/components/common/Button';
import Icon, { IconType } from '~/components/common/Icon';
import Portal from '~/components/common/Portal';
import Select from '~/components/common/Select';
import JsonViewer from '~/components/common/JsonViewer';
import { useSettingsContext } from '~/logic/SettingsContext/SettingsContext';
import { ExpandTreeState, ExpandTreeStateTitlesMap } from '~/components/common/JsonViewer/ExpandTreeState';
import { expandLevelOptions } from '~/components/common/JsonViewer/ExpandLevel';
import { ExtensionTheme, JsonViewerTheme } from '~/logic/SettingsContext/Theme';
import { ListView, listViewDescriptions, listViewLabels } from '~/logic/SettingsContext/ListView';
import { ServerGroupState, serverGroupStateOptions } from '~/logic/SettingsContext/ServerGroupState';
import { serverLoggerPackageName, serverLoggerPackageUrl } from '~/logic/HTTPArchive/serverLog';
import useIsNarrowLayout from '~/logic/common/useIsNarrowLayout';
import { IChoice, Segmented, Toggle } from './controls';
import { SettingsTab, settingsTabs } from './SettingsTab';
import styles from './settings.scss';

interface IComponentProps {
  onClose: () => void;
}

interface ISettingRow {
  id: string;
  tab: SettingsTab;
  group: string;
  title?: string;
  description?: React.ReactNode;
  // Extra words the search should find this row by.
  keywords?: string;
  control: React.ReactNode;
  // Wide controls (tiles, previews) sit under the text rather than beside it.
  isBlock?: boolean;
  isNested?: boolean;
  // Previews illustrate a group; they are not settings, so search skips them.
  isPreview?: boolean;
}

const tabStepMap: Record<string, number> = {
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1
};

const jsonSample = {
  jsonrpc: '2.0',
  id: 7,
  result: { user: { id: 4182, name: 'Ada Lovelace', roles: ['admin', 'billing'] }, balance: '0x1bc16d674ec80000' }
};

const expandTreeStateChoices: IChoice<ExpandTreeState>[] = [
  ExpandTreeState.Default,
  ExpandTreeState.Expanded,
  ExpandTreeState.Collapsed
].map((key) => ({ key, label: ExpandTreeStateTitlesMap[key] }));

const expandLevelChoices: IChoice<number>[] = expandLevelOptions.map(({ key, value }) => ({ key, label: value }));

const getSearchText = (row: ISettingRow): string =>
  [row.title, typeof row.description === 'string' ? row.description : '', row.keywords, row.group, row.tab]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

const Settings = ({ onClose }: IComponentProps) => {
  const [activeTab, setActiveTab] = useState(SettingsTab.Capture);
  const [query, setQuery] = useState<string>('');
  const tabRefs = useRef<Partial<Record<SettingsTab, HTMLButtonElement>>>({});
  const isNarrowLayout = useIsNarrowLayout();
  const {
    preserveLog,
    setPreserveLog,
    showRequestUrl,
    setShowRequestUrl,
    showCorsBadge,
    setShowCorsBadge,
    expandTreeState,
    setExpandTreeState,
    expandLevel,
    setExpandLevel,
    showCollapsedPreview,
    setShowCollapsedPreview,
    expandedWebsocketMessagesState,
    setExpandedWebsocketMessagesState,
    extensionTheme,
    setExtensionTheme,
    jsonViewerTheme,
    setJsonViewerTheme,
    autoScroll,
    setAutoScroll,
    includeJsonRpcLogs,
    setIncludeJsonRpcLogs,
    includeWebsocketLogs,
    setIncludeWebsocketLogs,
    includeServerLogs,
    setIncludeServerLogs,
    showWaterfallColumn,
    setShowWaterfallColumn,
    showStatusColumn,
    setShowStatusColumn,
    showSizeColumn,
    setShowSizeColumn,
    showTimeColumn,
    setShowTimeColumn,
    listView,
    setListView,
    serverGroupState,
    setServerGroupState,
    resilientCapture,
    setResilientCapture
  } = useSettingsContext();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const step = tabStepMap[e.key];

    if (!step) return;

    e.preventDefault();
    e.stopPropagation();

    const nextIndex = (settingsTabs.indexOf(activeTab) + step + settingsTabs.length) % settingsTabs.length;
    const nextTab = settingsTabs[nextIndex];

    setActiveTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // The first Escape clears the search; the next one closes the page.
    if (e.key === 'Escape' && query) {
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation();
      setQuery('');
    }
  };

  const handleServerLoggerLinkClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    chrome.tabs.create({ url: serverLoggerPackageUrl });
  };

  const isTableView = listView === ListView.Table;

  const toggle = (id: string, checked: boolean, set: (value: boolean) => void, isDisabled = false) => (
    <Toggle id={`settings-${id}`} checked={checked} isDisabled={isDisabled} onChange={set} />
  );

  const rows: ISettingRow[] = [
    {
      id: 'preserveLog',
      tab: SettingsTab.Capture,
      group: 'Session',
      title: 'Keep log',
      description: 'Keep the list across page navigations instead of starting fresh.',
      keywords: 'preserve navigation reload',
      control: toggle('preserveLog', preserveLog, setPreserveLog)
    },
    {
      id: 'autoScroll',
      tab: SettingsTab.Capture,
      group: 'Session',
      title: 'Follow new calls',
      description: 'Scroll to the latest call as it arrives, while nothing is selected.',
      keywords: 'autoscroll scroll latest',
      control: toggle('autoScroll', autoScroll, setAutoScroll)
    },
    {
      id: 'includeJsonRpcLogs',
      tab: SettingsTab.Capture,
      group: 'Show',
      title: 'JSON-RPC over HTTP',
      description: 'Calls the page makes with fetch or XHR.',
      keywords: 'include logs http filter',
      control: toggle('includeJsonRpcLogs', includeJsonRpcLogs, setIncludeJsonRpcLogs)
    },
    {
      id: 'includeWebsocketLogs',
      tab: SettingsTab.Capture,
      group: 'Show',
      title: 'WebSocket messages',
      description: 'Frames in both directions, SockJS included.',
      keywords: 'include logs ws socket filter',
      control: toggle('includeWebsocketLogs', includeWebsocketLogs, setIncludeWebsocketLogs)
    },
    {
      id: 'includeServerLogs',
      tab: SettingsTab.Capture,
      group: 'Show',
      title: 'Server-side calls',
      description: (
        <>
          Calls your server made while answering the page. They appear only when your app uses{' '}
          <a href={serverLoggerPackageUrl} onClick={handleServerLoggerLinkClick}>
            {serverLoggerPackageName}
          </a>
          .
        </>
      ),
      keywords: 'include logs ssr bff server logger filter',
      control: toggle('includeServerLogs', includeServerLogs, setIncludeServerLogs)
    },
    {
      id: 'extensionTheme',
      tab: SettingsTab.Display,
      group: 'Appearance',
      title: 'Theme',
      description: 'System follows the DevTools theme.',
      keywords: 'dark light appearance colour color',
      control: (
        <Segmented<ExtensionTheme>
          name="extensionTheme"
          label="Theme"
          value={extensionTheme}
          options={[ExtensionTheme.System, ExtensionTheme.Light, ExtensionTheme.Dark].map((key) => ({
            key,
            label: key
          }))}
          onChange={setExtensionTheme}
        />
      )
    },
    {
      id: 'listView',
      tab: SettingsTab.Display,
      group: 'Appearance',
      title: 'List style',
      description: `${listViewDescriptions[listView]}. Also in the command palette.`,
      keywords: 'table inspector conversation timeline view layout',
      isBlock: true,
      control: (
        <Segmented<ListView>
          name="listView"
          label="List style"
          value={listView}
          options={Object.values(ListView).map((key) => ({ key, label: listViewLabels[key] }))}
          onChange={setListView}
        />
      )
    },
    {
      id: 'showRequestUrl',
      tab: SettingsTab.Display,
      group: 'Table',
      title: 'Endpoint',
      description: isTableView ? 'The url after each method.' : 'Applies to the Table style.',
      keywords: 'show url endpoint host',
      control: toggle('showRequestUrl', showRequestUrl, setShowRequestUrl)
    },
    {
      id: 'showCorsBadge',
      tab: SettingsTab.Display,
      group: 'Table',
      title: 'CORS tag',
      description: 'Marks a call to another origin - a different scheme, host or port than the page that made it.',
      keywords: 'cors cross origin badge tag domain',
      control: toggle('showCorsBadge', showCorsBadge, setShowCorsBadge)
    },
    ...[
      {
        id: 'showWaterfallColumn',
        title: 'Waterfall column',
        checked: showWaterfallColumn,
        set: setShowWaterfallColumn
      },
      { id: 'showStatusColumn', title: 'Status column', checked: showStatusColumn, set: setShowStatusColumn },
      { id: 'showSizeColumn', title: 'Size column', checked: showSizeColumn, set: setShowSizeColumn },
      { id: 'showTimeColumn', title: 'Time column', checked: showTimeColumn, set: setShowTimeColumn }
    ].map(({ id, title, checked, set }): ISettingRow => ({
      id,
      tab: SettingsTab.Display,
      group: 'Table',
      title,
      // Postponed, not overridden: the stored value is still honoured on widening.
      description: isNarrowLayout ? 'Hidden while the panel is this narrow - it returns when you widen it.' : undefined,
      keywords: 'column table show hide',
      control: toggle(id, checked, set)
    })),
    {
      id: 'serverGroupState',
      tab: SettingsTab.Display,
      group: 'Server calls',
      title: 'Groups start',
      description: 'How each group of server-side calls starts. Clicking it still toggles.',
      keywords: 'collapsed expanded server group',
      control: (
        <Segmented<ServerGroupState>
          name="serverGroupState"
          label="Server calls group"
          value={serverGroupState}
          options={serverGroupStateOptions.map(({ key, value }) => ({ key, label: value }))}
          onChange={setServerGroupState}
        />
      )
    },
    {
      id: 'jsonPreview',
      tab: SettingsTab.Json,
      group: 'JSON tree',
      isPreview: true,
      isBlock: true,
      control: (
        <div className={styles.jsonPreview}>
          <JsonViewer src={jsonSample} expandTreeState={expandTreeState} expandLevel={expandLevel} />
        </div>
      )
    },
    {
      id: 'jsonViewerTheme',
      tab: SettingsTab.Json,
      group: 'JSON tree',
      title: 'Colours',
      description: 'System matches the panel; the rest are the classic base16 themes.',
      keywords: 'theme json viewer color colour',
      control: (
        <Select<JsonViewerTheme>
          id="settings-jsonViewerTheme"
          name="jsonViewerTheme"
          className={styles.select}
          options={Object.values(JsonViewerTheme).map((key) => ({ key, value: key }))}
          value={jsonViewerTheme}
          onChange={(e) => setJsonViewerTheme(e.target.value as JsonViewerTheme)}
        />
      )
    },
    {
      id: 'expandTreeState',
      tab: SettingsTab.Json,
      group: 'JSON tree',
      title: 'Opens',
      description: 'How the request and response trees start.',
      keywords: 'expand collapse open state',
      control: (
        <Segmented<ExpandTreeState>
          name="expandTreeState"
          label="Opens"
          value={expandTreeState}
          options={expandTreeStateChoices}
          onChange={setExpandTreeState}
        />
      )
    },
    ...(expandTreeState === ExpandTreeState.Expanded
      ? [
          {
            id: 'expandLevel',
            tab: SettingsTab.Json,
            group: 'JSON tree',
            title: 'Depth',
            description: 'How many levels Expanded opens.',
            keywords: 'expand level depth',
            isNested: true,
            control: (
              <Segmented<number>
                name="expandLevel"
                label="Depth"
                value={expandLevel}
                options={expandLevelChoices}
                onChange={setExpandLevel}
              />
            )
          }
        ]
      : []),
    {
      id: 'showCollapsedPreview',
      tab: SettingsTab.Json,
      group: 'JSON tree',
      title: 'Preview collapsed nodes',
      description: 'Show the first entry of a collapsed object instead of an ellipsis.',
      keywords: 'ellipsis preview collapsed',
      control: toggle('showCollapsedPreview', showCollapsedPreview, setShowCollapsedPreview)
    },
    {
      id: 'expandedWebsocketMessagesState',
      tab: SettingsTab.Json,
      group: 'WebSocket messages',
      title: 'Opens',
      description: 'How a WebSocket frame’s tree starts.',
      keywords: 'ws socket expand collapse',
      control: (
        <Segmented<ExpandTreeState>
          name="expandedWebsocketMessagesState"
          label="WebSocket messages open"
          value={expandedWebsocketMessagesState}
          options={expandTreeStateChoices}
          onChange={setExpandedWebsocketMessagesState}
        />
      )
    },
    {
      id: 'resilientCapture',
      tab: SettingsTab.Troubleshooting,
      group: 'Resilient capture',
      title: 'Read calls inside the page',
      description: 'Turn this on if requests appear in the Network tab but not here.',
      keywords: 'resilient capture fetch patch react devtools missing',
      control: toggle('resilientCapture', resilientCapture, setResilientCapture)
    },
    {
      id: 'resilientCaptureHint',
      tab: SettingsTab.Troubleshooting,
      group: 'Resilient capture',
      isPreview: true,
      isBlock: true,
      control: (
        <div className={styles.notes}>
          <p>
            Another DevTools extension patching <code>window.fetch</code> makes Chrome credit it as the request&apos;s
            initiator, which stops this panel from being told about the request at all.{' '}
            <strong>React DevTools 7.0.1 does this</strong> - if it is installed, this is almost certainly why.
          </p>
          <p>
            This works around it by reading requests inside the page instead of relying on Chrome to report them, and
            also shows each call while it is still in flight. Costs: this patches <code>window.fetch</code> on every
            page, so <code>fetch.toString()</code> no longer reads as native and other DevTools extensions may stop
            seeing these requests. Only <code>fetch</code> is covered - not XHR - and a page that captured{' '}
            <code>fetch</code> before this loads is missed.
          </p>
        </div>
      )
    }
  ];

  const needle = query.trim().toLowerCase();
  const visibleRows = needle
    ? rows.filter((row) => !row.isPreview && getSearchText(row).includes(needle))
    : rows.filter((row) => row.tab === activeTab);
  const sections = (() => {
    const result: { tab: SettingsTab; groups: { name: string; rows: ISettingRow[] }[] }[] = [];

    visibleRows.forEach((row) => {
      let section = result.find(({ tab }) => tab === row.tab);

      if (!section) {
        section = { tab: row.tab, groups: [] };
        result.push(section);
      }

      let group = section.groups.find(({ name }) => name === row.group);

      if (!group) {
        group = { name: row.group, rows: [] };
        section.groups.push(group);
      }

      group.rows.push(row);
    });

    return result;
  })();

  const renderRow = (row: ISettingRow) => {
    if (row.isPreview) {
      return (
        <div key={row.id} className={styles.previewRow}>
          {row.control}
        </div>
      );
    }

    return (
      <div key={row.id} className={cn(styles.row, { [styles.isBlock]: row.isBlock, [styles.isNested]: row.isNested })}>
        <div className={styles.rowText}>
          <label className={styles.rowTitle} htmlFor={`settings-${row.id}`}>
            {row.title}
          </label>
          {row.description && <p className={styles.rowDescription}>{row.description}</p>}
        </div>
        <div className={styles.rowControl}>{row.control}</div>
      </div>
    );
  };

  return (
    <Portal>
      <div className={styles.settingsWrapper}>
        <header className={styles.header}>
          <span className={styles.title}>Settings</span>
          <label className={styles.search} htmlFor="settings-search">
            <span className={styles.searchIcon} aria-hidden="true" />
            <span className={styles.visuallyHidden}>Search settings</span>
            <input
              id="settings-search"
              type="search"
              placeholder="Search"
              value={query}
              autoComplete="off"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
            />
          </label>
          <Button className={styles.closeButton} onClick={onClose} title="Close (Esc)">
            <Icon type={IconType.Close} />
          </Button>
        </header>
        <div className={styles.settingsBody}>
          <div className={styles.sidebar} role="tablist" aria-orientation="vertical" aria-label="Settings sections">
            {settingsTabs.map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={!needle && tab === activeTab}
                tabIndex={tab === activeTab ? 0 : -1}
                ref={(el) => {
                  tabRefs.current[tab] = el;
                }}
                className={cn(styles.tabButton, { [styles.isActive]: !needle && tab === activeTab })}
                onClick={() => {
                  setQuery('');
                  setActiveTab(tab);
                }}
                onKeyDown={handleTabKeyDown}
              >
                {tab}
              </button>
            ))}
          </div>
          <div className={styles.content} role="tabpanel" aria-label={needle ? 'Search results' : activeTab}>
            <div className={styles.contentInner}>
              {needle && !visibleRows.length && <p className={styles.noResults}>Nothing matches “{query}”.</p>}
              {sections.map((section) => (
                <React.Fragment key={section.tab}>
                  {needle && <h2 className={styles.resultsTitle}>{section.tab}</h2>}
                  {section.groups.map((group) => (
                    <section key={group.name} className={styles.group}>
                      <h3 className={styles.groupTitle}>{group.name}</h3>
                      <div className={styles.groupBody}>{group.rows.map(renderRow)}</div>
                    </section>
                  ))}
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
};

export default Settings;
