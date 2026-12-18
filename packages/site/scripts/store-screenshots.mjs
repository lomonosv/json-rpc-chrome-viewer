// Renders the Chrome Web Store images from the real panel - five 1280x800
// screenshots and the 1400x560 promo (`marquee`): store/frame.html puts a
// headline over the site's live demo (public/demo/, the extension's own
// bundle) framed as a DevTools window, and headless Chrome drives the panel
// into each state before capturing it. Captures are 24-bit PNG with no alpha,
// as the store requires. Rerun it after a UI change and upload the files from
// store/out/.
//
//   pnpm exec nx run site:store-screenshots
//
// Needs Google Chrome; set CHROME_PATH if it is not in the default macOS place.
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(site, 'store', 'out');
const chromePath = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const width = 1280;
const height = 800;

// Each shot: the copy, the demo's query string, and what to do in the panel.
// `run` is evaluated in the frame page, where `panel` is the panel's document.
const shots = [
  {
    file: '1-calls.png',
    title: 'Every call is POST /rpc.\nSee them by method.',
    accent: 'See them by method.',
    lead: 'HTTP and WebSocket JSON-RPC in its own DevTools panel, each request paired with its response.',
    demo: 'theme=dark&listWidth=720',
    run: `clickMethod('listOrders')`
  },
  {
    file: '2-timing.png',
    title: 'See where the time goes',
    accent: 'time goes',
    lead: 'A waterfall for every call, with queueing, connection, waiting and download broken down.',
    demo: 'theme=dark&listWidth=720',
    run: `clickMethod('listOrders')`,
    hover: 'listOrders'
  },
  {
    file: '3-search.png',
    title: 'Find any value, anywhere',
    accent: 'anywhere',
    lead: 'Search methods, params and responses at once. Dark and light themes, four list styles.',
    demo: 'theme=light&listWidth=720',
    run: `setSelect('searchScope', 'all'); setInput('filter', '4182'); clickMethod('getProfile')`
  },
  {
    file: '4-server.png',
    title: 'Even the calls your server made',
    accent: 'your server made',
    lead: 'SSR and backend calls, grouped under the page load that made them.',
    demo: 'theme=dark&listWidth=720',
    run: `clickMethod('getMenu')`
  },
  {
    file: '5-mock.png',
    title: 'Mock any response in one click',
    accent: 'in one click',
    lead: 'Answer a method with your own result or error, status and delay. No backend changes.',
    demo: 'theme=dark&rules',
    run: `panel.querySelector('button[title^="Responses are being mocked"], button[title="Response interceptor"]').click()`,
    // The demo's rules include a broken one (to show the warnings), and it opens
    // selected; delete it and show a working rule instead.
    then: `clickText('button', 'Delete'); clickText('button', 'getProfile')`
  },
  {
    file: 'promo-marquee-1400x560.png',
    size: [1400, 560],
    layout: 'marquee',
    title: 'Every JSON-RPC call,\nby method.',
    accent: 'by method.',
    lead: 'The JSON-RPC panel for Chrome DevTools.',
    // Nothing selected, so the whole table shows: tags, errors, waterfall.
    demo: 'theme=dark',
    run: `true`
  }
];

// Helpers available to `run`, defined in the frame page.
const helpers = `
  var panel = document.getElementById('panel').contentDocument;
  var view = panel.defaultView;
  var findMethod = (label) =>
    [...panel.querySelectorAll('[data-method-label]')].find((el) => el.textContent === label);
  var clickMethod = (label) => findMethod(label).click();
  var clickText = (selector, text) =>
    [...panel.querySelectorAll(selector)].reverse().find((el) => el.textContent.trim().startsWith(text)).click();
  var setInput = (name, value) => {
    const input = panel.querySelector('input[name="' + name + '"]');
    Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new view.Event('input', { bubbles: true }));
  };
  var setSelect = (name, value) => {
    const select = panel.querySelector('select[name="' + name + '"]');
    Object.getOwnPropertyDescriptor(view.HTMLSelectElement.prototype, 'value').set.call(select, value);
    select.dispatchEvent(new view.Event('change', { bubbles: true }));
  };
  var waterfallCenter = (label) => {
    const row = findMethod(label).closest('[class*="_requestWrapper_"]');
    const box = row.querySelector('[class^="_waterfall_"]').getBoundingClientRect();
    const frame = document.getElementById('panel').getBoundingClientRect();
    return { x: frame.x + box.x + box.width / 2, y: frame.y + box.y + box.height / 2 };
  };
`;

const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2' };

// public/ for the demo and the icon, store/ for the frame, and the extension's
// bundled Geist so the headline uses the panel's typeface.
const roots = [
  ['/fonts/', join(site, '..', 'extension', 'node_modules', '@fontsource-variable')],
  ['/store/', join(site, 'store')],
  ['/', join(site, 'public')]
];

const serve = () =>
  new Promise((resolve) => {
    const server = createServer((request, response) => {
      const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      const [prefix, root] = roots.find(([start]) => path.startsWith(start));
      const file = normalize(join(root, path.slice(prefix.length)));

      if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
        response.writeHead(404).end();
        return;
      }

      response.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
      createReadStream(file).pipe(response);
    });

    server.listen(0, '127.0.0.1', () => resolve(server));
  });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const launchChrome = async () => {
  const profile = mkdtempSync(join(tmpdir(), 'store-shots-'));
  const chrome = spawn(
    chromePath,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--window-size=${width},${height}`,
      `--user-data-dir=${profile}`,
      'about:blank'
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  );

  const endpoint = await new Promise((resolve, reject) => {
    let log = '';
    chrome.stderr.on('data', (chunk) => {
      log += chunk;
      const match = log.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) resolve(match[1]);
    });
    chrome.on('exit', () => reject(new Error(`Chrome exited before it was ready:\n${log}`)));
  });

  const port = new URL(endpoint).port;
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const socket = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));

  let nextId = 0;
  const pending = new Map();
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    pending.get(message.id)?.(message);
    pending.delete(message.id);
  });

  const send = (method, params = {}) =>
    new Promise((resolve) => {
      nextId += 1;
      pending.set(nextId, resolve);
      socket.send(JSON.stringify({ id: nextId, method, params }));
    });

  const close = async () => {
    socket.close();
    const exited = new Promise((resolve) => chrome.once('exit', resolve));
    chrome.kill();
    await exited;
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };

  return { send, close };
};

const evaluate = async (send, expression) => {
  const { result } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  }
  return result.result.value;
};

if (!existsSync(join(site, 'public', 'demo', 'application.js'))) {
  console.error('store-screenshots: public/demo/ is missing; run `node scripts/prepare-demo.mjs` first.');
  process.exit(1);
}

mkdirSync(out, { recursive: true });

const server = await serve();
const origin = `http://127.0.0.1:${server.address().port}`;
const { send, close } = await launchChrome();

try {
  await send('Page.enable');

  // `node scripts/store-screenshots.mjs marquee` renders only the files whose name contains it.
  const only = process.argv[2];

  for (const shot of shots.filter(({ file }) => !only || file.includes(only))) {
    const [shotWidth, shotHeight] = shot.size || [width, height];
    await send('Emulation.setDeviceMetricsOverride', {
      width: shotWidth,
      height: shotHeight,
      deviceScaleFactor: 1,
      mobile: false
    });

    const query = new URLSearchParams({
      layout: shot.layout || '',
      title: shot.title,
      accent: shot.accent,
      lead: shot.lead,
      theme: new URLSearchParams(shot.demo).get('theme'),
      demo: shot.demo
    });
    await send('Page.navigate', { url: `${origin}/store/frame.html?${query}` });
    // The demo plays its scripted traffic over the first ~4 s.
    await sleep(4500);
    await evaluate(send, `${helpers}; ${shot.run}; true`);
    await sleep(800);

    if (shot.then) {
      await evaluate(send, `${helpers}; ${shot.then}; true`);
      await sleep(800);
    }

    if (shot.hover) {
      const { x, y } = await evaluate(send, `${helpers}; waterfallCenter(${JSON.stringify(shot.hover)})`);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await sleep(600);
    }

    const { data } = (await send('Page.captureScreenshot', { format: 'png' })).result;
    writeFileSync(join(out, shot.file), Buffer.from(data, 'base64'));
    console.log(`store-screenshots: ${join('store', 'out', shot.file)}`);
  }
} finally {
  await close();
  server.close();
}
