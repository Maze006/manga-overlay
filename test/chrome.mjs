// Loads the extension into real Chrome with a throwaway profile, over a private pipe.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
export async function launch(profile) {
  fs.mkdirSync(profile, { recursive: true });
  const p = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--headless=new', '--window-size=1000,900', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  let id = 0, buf = '';
  const waiting = new Map(), events = [];
  p.stdio[4].on('data', d => { buf += d; let i; while ((i = buf.indexOf('\0')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); } else events.push(m); } });
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); p.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0'); });
  const { id: ext } = await send('Extensions.loadUnpacked', { path: process.env.EXT || path.join(root, 'extension') });
  const targets = async () => (await send('Target.getTargets')).targetInfos;
  const attach = async targetId => { const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }); await send('Runtime.enable', {}, sessionId); return { send: (m, a) => send(m, a, sessionId), sessionId,
    eval: async (expression, userGesture = false) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture }, sessionId); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; } }; };
  const open = async url => {
    const { targetId } = await send('Target.createTarget', { url });
    for (let i = 0; i < 40 && (await targets()).find(t => t.targetId === targetId)?.url !== url; i++) await sleep(50);
    await sleep(400); // let the page settle before talking to it
    return attach(targetId);
  };
  return { ext, send, targets, attach, open, events, close: async () => { await send('Browser.close').catch(() => {}); await new Promise(r => p.exitCode !== null ? r() : p.on('exit', r)); } };
}
export const sleep = ms => new Promise(r => setTimeout(r, ms));
