// Panel-local signals between components that do not share a parent with the
// state, rather than lifting it into a context. Both live in the panel's own
// window, so nothing outside it can send or hear them.
export enum PanelEvent {
  OpenCommandPalette = 'json-rpc-viewer:open-command-palette',
  OpenSettings = 'json-rpc-viewer:open-settings'
}

export const emitPanelEvent = (event: PanelEvent) => window.dispatchEvent(new Event(event));
