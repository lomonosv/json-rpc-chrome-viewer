export enum SettingsTab {
  Capture = 'Capture',
  Look = 'Look',
  List = 'List',
  Json = 'JSON',
  Troubleshooting = 'Troubleshooting'
}

export const settingsTabs = Object.values(SettingsTab);

export const settingsTabDescriptions: Record<SettingsTab, string> = {
  [SettingsTab.Capture]: 'What the panel records',
  [SettingsTab.Look]: 'Theme, list style and layout',
  [SettingsTab.List]: 'Rows and columns',
  [SettingsTab.Json]: 'How payloads open',
  [SettingsTab.Troubleshooting]: 'When calls go missing'
};
