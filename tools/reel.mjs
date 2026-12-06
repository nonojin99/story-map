// 회차를 녹화 모드(?rec=1)로 재생해 세로 릴스 MP4(1080×1920)로 만든다.
// 사용: node tools/reel.mjs <회차id> [out.mp4] [fps=30]      예) node tools/reel.mjs sg-01
// 필요: Microsoft Edge, python, ffmpeg(PATH). 의존 패키지 없음(Node 22+ 내장 WebSocket·fetch).
// 방식: 페이지의 시계(setTimeout·rAF·performance.now·CSS 애니메이션)를 가상 시계로 바꿔
//       한 프레임(1/fps초)씩 넘기며 캡처한다 → 실시간 녹화와 달리 끊김 없이 일정하다.
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs"; import path from "node:path"; import os from "node:os";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const [ep = "sg-01", outArg, fpsArg] = process.argv.slice(2);
const fps = Number(fpsArg || 30), dt = 1000 / fps;
const out = path.resolve(outArg || path.join(ROOT, "out", `${ep}-reel.mp4`));
fs.mkdirSync(path.dirname(out), { recursive: true });
const W = 432, H = 768, DSF = 2.5;               // CSS 432×768 × 2.5 = 1080×1920
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 페이지보다 먼저 심는 가상 시계
const CLOCK = `(() => {
  let now = 0, seq = 0; const q = new Map(); const RT = window.setTimeout.bind(window);
  const real = () => new Promise(r => RT(r, 0));
  performance.now = () => now; const D0 = Date.now(); Date.now = () => D0 + now;
  window.setTimeout = (f, ms = 0, ...a) => { const id = ++seq; q.set(id, { t: now + Math.max(0, +ms || 0), f: () => f(...a) }); return id; };
  window.setInterval = (f, ms = 0, ...a) => { const iv = Math.max(1, +ms || 0), id = ++seq; q.set(id, { t: now + iv, iv, f: () => f(...a) }); return id; };
  window.clearTimeout = window.clearInterval = id => { q.delete(id); };
  let raf = [];
  window.requestAnimationFrame = f => { const id = ++seq; raf.push({ id, f }); return id; };
  window.cancelAnimationFrame = id => { raf = raf.filter(x => x.id !== id); };
  const seen = new WeakMap();
  window.__tick = async dt => {
    const end = now + dt;
    for (;;) {
      let best = null; for (const [id, x] of q) if (x.t <= end && (!best || x.t < best[1].t)) best = [id, x];
      if (!best) break; const [id, x] = best; now = x.t;
      if (x.iv) x.t += x.iv; else q.delete(id);
      try { x.f(); } catch (e) { console.error(e); } await real();
    }
    now = end; const r = raf; raf = []; for (const x of r) { try { x.f(now); } catch (e) { console.error(e); } } await real();
    for (const a of document.getAnimations()) { if (!seen.has(a)) { seen.set(a, now); a.pause(); } a.currentTime = now - seen.get(a); }
    return now;
  };
})();`;

const port = 8800 + Math.floor(Math.random() * 150), dport = port + 200;
const srv = spawn("python", ["-m", "http.server", String(port), "--bind", "127.0.0.1", "--directory", ROOT], { stdio: "ignore" });
const prof = fs.mkdtempSync(path.join(os.tmpdir(), "reel-"));
const edge = spawn(EDGE, ["--headless=new", "--hide-scrollbars", "--use-angle=swiftshader", "--force-color-profile=srgb",
  `--remote-debugging-port=${dport}`, `--user-data-dir=${prof}`, "about:blank"], { stdio: "ignore" });
const cleanup = () => { try { srv.kill(); } catch {} try { execFileSync("powershell", ["-NoProfile", "-Command",
  `Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*${path.basename(prof)}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { stdio: "ignore" }); } catch {} };

try {
  let target; for (let i = 0; i < 80 && !target; i++) { try { target = (await (await fetch(`http://127.0.0.1:${dport}/json`)).json()).find(t => t.type === "page"); } catch { await sleep(250); } }
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener("open", r));
  let id = 0; const pend = new Map(), logs = [];
  ws.addEventListener("message", e => { const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") logs.push(m.params.args.map(a => a.value ?? a.description).join(" "));
    if (m.method === "Runtime.exceptionThrown") logs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

  await send("Page.enable"); await send("Runtime.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: CLOCK });
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: DSF, mobile: true });
  for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${port}/`); break; } catch { await sleep(150); } }
  await send("Page.navigate", { url: `http://127.0.0.1:${port}/?rec=1#${ep}` });
  for (let i = 0; i < 200 && !(await ev("window.__recReady===true")); i++) await sleep(150);
  if (!(await ev("window.__recReady===true"))) throw new Error("회차를 불러오지 못함: " + logs.join(" | "));
  await ev(`document.fonts.ready.then(() => Promise.all(['900 19px "Noto Serif KR"','900 30px "Noto Serif KR"','400 16px "Noto Sans KR"','700 16px "Noto Sans KR"','900 9px "Noto Sans KR"'].map(f => document.fonts.load(f))))`);
  await ev("window.__tick(0)");
  await ev("void window.__recStart()");

  const frames = path.join(prof, "f"); fs.mkdirSync(frames);
  let n = 0; const max = fps * 240;
  for (; n < max; n++) {
    await ev(`window.__tick(${dt})`);
    const s = await send("Page.captureScreenshot", { format: "jpeg", quality: 92 });
    fs.writeFileSync(path.join(frames, String(n).padStart(5, "0") + ".jpg"), Buffer.from(s.result.data, "base64"));
    if (n % fps === 0 && (await ev("window.__done===true"))) break;
    if (n % (fps * 10) === 0) process.stdout.write(`${Math.round(n / fps)}s `);
  }
  console.log();
  ws.close();
  fs.copyFileSync(path.join(frames, String(Math.round(fps * 1.2)).padStart(5, "0") + ".jpg"), out.replace(/\.mp4$/, "-cover.jpg"));
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", path.join(frames, "%05d.jpg"),
    "-vf", "scale=1080:1920:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-r", String(fps), "-movflags", "+faststart", out]);
  console.log(path.basename(out), `${n + 1} frames = ${((n + 1) / fps).toFixed(1)}s`, Math.round(fs.statSync(out).size / 1024) + "KB");
  if (logs.length) console.log("콘솔 에러:", logs.join(" | "));
} finally { cleanup(); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} }
