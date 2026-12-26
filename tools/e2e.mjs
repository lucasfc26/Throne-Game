// Partida completa: servidor real + dois processos do cliente, com queda de um jogador e reinicio do servidor no meio.
//   node tools/e2e.mjs            usa o projeto Godot
//   node tools/e2e.mjs --exe      usa o executavel exportado (antes: node tools/export-game.mjs --test)
//   node tools/e2e.mjs --memory   sem Postgres/Redis (pula o reinicio do servidor)
import { execFileSync, spawn } from 'node:child_process'; import { existsSync } from 'node:fs'; import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..'), exported = process.argv.includes('--exe'), godot = exported ? resolve(root, '.tools/e2e_exe/THRONE_teste.exe') : process.env.GODOT ?? resolve(root, '.tools/godot/Godot_v4.8-stable_win64_console.exe'), memory = process.argv.includes('--memory'), PORT = 8799, url = `http://127.0.0.1:${PORT}`;
if (!existsSync(godot)) throw new Error(`Godot não encontrado em ${godot}. Defina a variável GODOT.`);
const env = { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', LOG_LEVEL: 'warn', JWT_SECRET: 'segredo-local-apenas-para-o-teste-e2e', RATE_AUTH_PER_MIN: '1000', THRONE_RESTORE_MIN_MS: '15000', ...(memory ? { THRONE_STORAGE: 'memory', THRONE_REDIS: 'off' } : { DATABASE_URL: 'postgresql://throne:throne@127.0.0.1:55433/throne_e2e', REDIS_URL: 'redis://127.0.0.1:56380/6' }) };
let scriptErrors = 0; const kids = new Set(); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const start = (cmd, args, tag, onLine) => { const p = spawn(cmd, args, { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] }); kids.add(p); let buf = ''; const read = (d) => { buf += d; const lines = buf.split(/\r?\n/); buf = lines.pop(); for (const l of lines) if (l.trim() && !/^(Godot Engine|OpenGL|Vulkan)/.test(l)) { console.log(l.startsWith('[') ? l : `[${tag}] ${l}`); onLine?.(l); if (/SCRIPT ERROR/.test(l)) scriptErrors++; if (/Parse Error/.test(l)) { console.error('FALHA script do cliente não compila'); cleanup(); process.exit(1); } } }; p.stdout.on('data', read); p.stderr.on('data', read); p.exit = new Promise((r) => p.once('exit', (c) => { kids.delete(p); r(c); })); return p; };
const server = async () => { const p = start(process.execPath, ['server/dist/main.js'], 'servidor'); for (let i = 0; i < 80; i++) { try { if ((await fetch(`${url}/health`)).ok) return p; } catch {} await sleep(250); } throw new Error('servidor não respondeu'); };
const client = (role, extra = [], onLine) => start(godot, [...(exported ? [] : ['--path', 'client']), '--position', '-4000,-4000', '--resolution', '1920x1080', ...(exported ? [] : ['res://tests/e2e_match.tscn']), '--', `--profile=e2e_${role}`, `--server=${url}`, `--role=${role}`, ...extra], role, onLine);
const guard = setTimeout(() => { console.error('FALHA tempo esgotado'); cleanup(); process.exit(1); }, 280_000);
const cleanup = () => { for (const p of kids) p.kill('SIGKILL'); };
let code = 1;

try {
  if (!memory) execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy', '--schema', 'server/prisma/schema.prisma'], { cwd: root, env, stdio: 'pipe' });
  let srv = await server(), restarted = false;
  const host = client('host', [], async (l) => { if (!memory && !restarted && /rodada 5 /.test(l)) { restarted = true; console.log('[teste] derrubando o servidor sem aviso'); srv.kill('SIGKILL'); await srv.exit; await sleep(1500); srv = await server(); console.log('[teste] servidor de volta'); } });
  const first = client('guest', ['--quit-round=3']); const left = await first.exit; if (left !== 77) throw new Error(`o convidado deveria sair de propósito, saiu com ${left}`);
  console.log('[teste] convidado caiu; reabrindo o jogo'); const again = client('guest', ['--resume=3']);
  const [h, g] = await Promise.all([host.exit, again.exit]); console.log(`[teste] host ${h}, convidado ${g}, servidor reiniciado: ${restarted}`); code = h || g || (!memory && !restarted) || scriptErrors ? 1 : 0; if (scriptErrors) console.log(`[teste] erros de script no cliente: ${scriptErrors}`);
} catch (e) { console.error('FALHA', e.message); } finally { clearTimeout(guard); cleanup(); }
console.log(code ? 'E2E FALHOU' : 'E2E OK'); process.exit(code);
