// Sobe o servidor do THRONE nesta maquina com um comando: npm run host
import { execFileSync, spawn, spawnSync } from 'node:child_process'; import { existsSync } from 'node:fs'; import { networkInterfaces } from 'node:os'; import { createServer } from 'node:net'; import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..'), run = (cmd, args, stdio = 'inherit') => spawnSync(cmd, args, { cwd: root, stdio, shell: process.platform === 'win32' && cmd === 'npm' }).status === 0;
const die = (m) => { console.error(`\n${m}`); process.exit(1); };
if (Number(process.versions.node.split('.')[0]) < 22) die('Instale o Node.js 22 ou mais novo: https://nodejs.org');
if (!existsSync(resolve(root, 'node_modules')) && !run('npm', ['install'])) die('Não foi possível instalar as dependências.');
if ((process.argv.includes('--build') || !existsSync(resolve(root, 'server/dist/main.js'))) && !run('npm', ['run', 'build'])) die('A compilação falhou.');
const env = { ...process.env }; let saved = false;
if (!process.argv.includes('--memory') && run('docker', ['info'], 'ignore')) {
  console.log('Preparando banco de dados...');
  if (run('docker', ['compose', '-f', 'docker-compose.dev.yml', 'up', '-d', '--wait'])) { env.DATABASE_URL ??= 'postgresql://throne:throne@127.0.0.1:55433/throne'; execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy', '--schema', 'server/prisma/schema.prisma'], { cwd: root, env, stdio: 'pipe' }); saved = true; }
}
if (!saved) { env.THRONE_STORAGE = 'memory'; env.THRONE_REDIS = 'off'; }
const port = env.PORT ?? '8787';
if (!(await new Promise((r) => { const s = createServer().once('error', () => r(false)).listen(Number(port), '0.0.0.0', () => s.close(() => r(true))); }))) die(`A porta ${port} já está em uso. O servidor talvez já esteja aberto em outra janela.`);
const lan = Object.entries(networkInterfaces()).flatMap(([name, list]) => (list ?? []).filter((i) => i.family === 'IPv4' && !i.internal && !/vEthernet|WSL|docker|VirtualBox|VMware/i.test(name)).map((i) => i.address));
console.log(`\nTHRONE\n  Neste computador:  http://127.0.0.1:${port}${lan.map((ip) => `\n  Outros na rede:    http://${ip}:${port}`).join('')}\n  Partidas salvas:   ${saved ? 'sim, em PostgreSQL' : 'NÃO (sem Docker, tudo some ao fechar)'}\n  No jogo: Configurações > endereço do servidor. Ctrl+C encerra.\n`);
const p = spawn(process.execPath, ['server/dist/main.js'], { cwd: root, env, stdio: 'inherit' }); process.on('SIGINT', () => {}); p.on('exit', (c) => process.exit(c ?? 0));
