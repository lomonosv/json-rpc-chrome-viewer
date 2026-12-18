// How the captured calls are presented. Table is the original list and the
// only style the layout modes (ViewMode) apply to; the other three open the
// selected call in place, inline or below the lanes.
export enum ListView {
  Table = 'table',
  Inspector = 'inspector',
  Conversation = 'conversation',
  Timeline = 'timeline'
}

export const listViewLabels: Record<ListView, string> = {
  [ListView.Table]: 'Table',
  [ListView.Inspector]: 'Inspector',
  [ListView.Conversation]: 'Conversation',
  [ListView.Timeline]: 'Timeline'
};

export const listViewDescriptions: Record<ListView, string> = {
  [ListView.Table]: 'Sortable columns with the selected call beside or below',
  [ListView.Inspector]: 'A dense list; the selected call opens in place',
  [ListView.Conversation]: 'Each call as a request and its reply',
  [ListView.Timeline]: 'Lanes per method on one zoomable time axis'
};

export const listViewOptions: { key: ListView; value: string }[] = Object.values(ListView).map((key) => ({
  key,
  value: listViewLabels[key]
}));

export const isListView = (value: unknown): value is ListView => Object.values(ListView).includes(value as ListView);
