// Gera build/THRONE.exe (--test: versao com as cenas de teste, usada por tools/e2e.mjs --exe). Requer o Godot 4.8 e os templates de Windows em .tools/ (ou GODOT=caminho).
import { spawnSync } from 'node:child_process'; import { existsSync, mkdirSync, statSync } from 'node:fs'; import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..'), godot = process.env.GODOT ?? resolve(root, '.tools/godot/Godot_v4.8-stable_win64_console.exe'), test = process.argv.includes('--test'), out = resolve(root, test ? '.tools/e2e_exe/THRONE_teste.exe' : 'build/THRONE.exe');
for (const f of [godot, resolve(root, '.tools/templates/windows_release_x86_64.exe')]) if (!existsSync(f)) { console.error(`Não encontrado: ${f}\nBaixe o Godot 4.8 e os export templates em https://godotengine.org/download/archive/4.8-stable/`); process.exit(1); }
mkdirSync(resolve(out, '..'), { recursive: true }); const r = spawnSync(godot, ['--headless', '--path', 'client', '--export-release', test ? 'Windows Teste' : 'Windows', out], { cwd: root, encoding: 'utf8', timeout: 170_000 });
const bad = `${r.stdout}${r.stderr}`.split(/\r?\n/).filter((l) => /\bERROR:|SCRIPT ERROR/.test(l)); if (bad.length) console.log(bad.join('\n'));
if (r.status !== 0 || !existsSync(out)) { console.error('Exportação falhou.'); process.exit(1); } console.log(`${out} (${(statSync(out).size / 1048576).toFixed(0)} MB)`);
