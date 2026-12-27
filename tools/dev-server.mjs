// Servidor de desenvolvimento, so para este computador: npm run dev:server. Quem joga usa o servidor oficial (documentation/DEPLOY.md).
import { execFileSync, spawn, spawnSync } from 'node:child_process'; import { existsSync } from 'node:fs'; import { createServer } from 'node:net'; import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..'), run = (cmd, args, stdio = 'inherit') => spawnSync(cmd, args, { cwd: root, stdio, shell: process.platform === 'win32' && cmd === 'npm' }).status === 0;
const die = (m) => { console.error(`\n${m}`); process.exit(1); };
if (!run('npm', ['run', 'build'])) die('A compilação falhou.');
const env = { ...process.env, HOST: '127.0.0.1' }; let saved = false;
if (!process.argv.includes('--memory') && run('docker', ['info'], 'ignore')) {
  console.log('Preparando banco de dados...');
  if (run('docker', ['compose', '-f', 'docker-compose.dev.yml', 'up', '-d', '--wait'])) { env.DATABASE_URL ??= 'postgresql://throne:throne@127.0.0.1:55433/throne'; execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy', '--schema', 'server/prisma/schema.prisma'], { cwd: root, env, stdio: 'pipe' }); saved = true; }
}
if (!saved) { env.THRONE_STORAGE = 'memory'; env.THRONE_REDIS = 'off'; }
const port = env.PORT ?? '8787';
if (!(await new Promise((r) => { const s = createServer().once('error', () => r(false)).listen(Number(port), '127.0.0.1', () => s.close(() => r(true))); }))) die(`A porta ${port} já está em uso. O servidor talvez já esteja aberto em outra janela.`);
console.log(`\nTHRONE, servidor de desenvolvimento em http://127.0.0.1:${port}\nPartidas salvas: ${saved ? 'sim, em PostgreSQL' : 'não (em memória, tudo some ao fechar)'}. O jogo aberto pelo editor já conecta aqui. Ctrl+C encerra.\n`);
const p = spawn(process.execPath, ['server/dist/main.js'], { cwd: root, env, stdio: 'inherit' }); process.on('SIGINT', () => {}); p.on('exit', (c) => process.exit(c ?? 0));
