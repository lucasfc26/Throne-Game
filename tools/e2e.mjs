// Testes com o jogo de verdade: servidor real atras de um proxy em /throne, contas da loja (simulada) e um processo do cliente por jogador.
//   node tools/e2e.mjs            partida completa, com queda de um jogador e reinicio do servidor no meio
//   node tools/e2e.mjs --screens  passa por todas as telas de salas e pelos avisos de erro (sem Postgres/Redis)
//   --exe      partida com o executavel exportado (antes: node tools/export-game.mjs --test)
//   --memory   partida sem Postgres/Redis (pula o reinicio do servidor)
import { execFileSync, spawn } from 'node:child_process'; import { existsSync, mkdirSync } from 'node:fs'; import { resolve } from 'node:path';
import { startProxy, startStore } from './store-like.mjs';
const root = resolve(import.meta.dirname, '..'), screens = process.argv.includes('--screens'), exported = !screens && process.argv.includes('--exe'), godot = exported ? resolve(root, '.tools/e2e_exe/THRONE_teste.exe') : process.env.GODOT ?? resolve(root, '.tools/godot/Godot_v4.8-stable_win64_console.exe'), memory = screens || process.argv.includes('--memory'), PORT = screens ? 8798 : 8799;
if (!existsSync(godot)) throw new Error(`Godot não encontrado em ${godot}. Defina a variável GODOT.`);
mkdirSync(resolve(root, '.tools/preview'), { recursive: true });
const account = (n, name) => ({ userId: `00000000-0000-4000-8000-00000000000${n}`, username: name.toLowerCase(), displayName: name });
const store = await startStore({ 'token-de-lancamento-host': account(1, 'Lucas'), 'token-de-lancamento-guest': account(2, 'Marina'), 'token-de-lancamento-solo': account(3, 'Helena') });
const proxy = await startProxy(() => PORT);
const env = { ...process.env, ...store.env, PORT: String(PORT), HOST: '127.0.0.1', LOG_LEVEL: 'warn', JWT_SECRET: 'segredo-local-apenas-para-o-teste-e2e', RATE_AUTH_PER_MIN: '1000', THRONE_RESTORE_MIN_MS: '15000', ...(memory ? { THRONE_STORAGE: 'memory', THRONE_REDIS: 'off' } : { DATABASE_URL: 'postgresql://throne:throne@127.0.0.1:55433/throne_e2e', REDIS_URL: 'redis://127.0.0.1:56380/6' }) };
let scriptErrors = 0; const kids = new Set(); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const start = (cmd, args, tag, onLine, extra = {}) => { const p = spawn(cmd, args, { cwd: root, env: { ...env, ...extra }, stdio: ['ignore', 'pipe', 'pipe'] }); kids.add(p); let buf = ''; const read = (d) => { buf += d; const lines = buf.split(/\r?\n/); buf = lines.pop(); for (const l of lines) if (l.trim() && !/^(Godot Engine|OpenGL|Vulkan)/.test(l)) { console.log(l.startsWith('[') ? l : `[${tag}] ${l}`); onLine?.(l); if (/SCRIPT ERROR/.test(l)) scriptErrors++; if (/Parse Error/.test(l)) { console.error('FALHA script do cliente não compila'); cleanup(); process.exit(1); } } }; p.stdout.on('data', read); p.stderr.on('data', read); p.exit = new Promise((r) => p.once('exit', (c) => { kids.delete(p); r(c); })); return p; };
const server = async () => { const p = start(process.execPath, ['server/dist/main.js'], 'servidor'); for (let i = 0; i < 80; i++) { try { if ((await fetch(`${proxy.url}/health`)).ok) return p; } catch {} await sleep(250); } throw new Error('servidor não respondeu'); };
// token vazio = aberto fora da loja
const client = (role, extra = [], onLine, token = `token-de-lancamento-${role}`, url = proxy.url) => start(godot, [...(exported ? [] : ['--path', 'client']), '--position', '-4000,-4000', '--resolution', '1920x1080', ...(exported ? [] : [`res://tests/${screens ? 'shell_flow' : 'e2e_match'}.tscn`]), '--', `--profile=e2e_${role}`, `--server=${url}`, `--role=${role}`, ...extra], role, onLine, { MASEL_LAUNCH_TOKEN: token });
const guard = setTimeout(() => { console.error('FALHA tempo esgotado'); cleanup(); process.exit(1); }, 280_000);
const cleanup = () => { for (const p of kids) p.kill('SIGKILL'); };

async function match() {
  if (!memory) execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy', '--schema', 'server/prisma/schema.prisma'], { cwd: root, env, stdio: 'pipe' });
  let srv = await server(), restarted = false;
  const host = client('host', [], async (l) => { if (!memory && !restarted && /rodada 5 /.test(l)) { restarted = true; console.log('[teste] derrubando o servidor sem aviso'); srv.kill('SIGKILL'); await srv.exit; await sleep(1500); srv = await server(); console.log('[teste] servidor de volta'); } });
  const first = client('guest', ['--quit-round=3']); const left = await first.exit; if (left !== 77) throw new Error(`o convidado deveria sair de propósito, saiu com ${left}`);
  console.log('[teste] convidado caiu; reabrindo o jogo'); const again = client('guest', ['--resume=3']);
  const [h, g] = await Promise.all([host.exit, again.exit]); console.log(`[teste] host ${h}, convidado ${g}, servidor reiniciado: ${restarted}`);
  return !h && !g && (memory || restarted);
}
async function allScreens() {
  await server();
  // 'offline' e 'down' nao tem jogo do outro lado: endereco morto e proxy de pe com o servidor parado
  const dead = await startProxy(() => 9);
  const roles = [client('host'), client('guest'), client('solo', [], (l) => { if (/token da loja vencido/.test(l)) store.expire('token-de-lancamento-solo'); }),
    client('outside', [], undefined, ''), client('offline', [], undefined, 'token-de-lancamento-host', 'http://127.0.0.1:9/throne'), client('down', [], undefined, 'token-de-lancamento-host', dead.url)];
  const codes = await Promise.all(roles.map((p) => p.exit)); await dead.stop(); console.log(`[teste] saídas: ${codes.join(', ')}`);
  return codes.every((c) => c === 0);
}

let ok = false;
try { ok = await (screens ? allScreens() : match()); if (scriptErrors) { ok = false; console.log(`[teste] erros de script no cliente: ${scriptErrors}`); } } catch (e) { console.error('FALHA', e.message); } finally { clearTimeout(guard); cleanup(); await proxy.stop(); await store.stop(); }
console.log(ok ? 'E2E OK' : 'E2E FALHOU'); process.exit(ok ? 0 : 1);
