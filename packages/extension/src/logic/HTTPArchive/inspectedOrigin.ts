/**
 * Resolves the inspected page's `location.origin`, or `null` when it cannot be
 * read (a restricted page, an orphaned panel). The last resort of the CORS
 * check, for a call that carried neither an `Origin` nor a `Referer`.
 */
export const getInspectedOrigin = (): Promise<string | null> =>
  new Promise((resolve) => {
    try {
      chrome.devtools.inspectedWindow.eval<string>('location.origin', (result, exceptionInfo) => {
        resolve(!exceptionInfo && typeof result === 'string' ? result : null);
      });
    } catch {
      resolve(null);
    }
  });
