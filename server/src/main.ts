import { startApp } from './app';
import { loadConfig, loadEnvFiles } from './core/config';
import { Logger } from './core/logger';

async function main() {
  loadEnvFiles();
  const app = await startApp(loadConfig());
  // para os relogios, espera a rodada em andamento, grava tudo e fecha as conexoes
  app.enableShutdownHooks();
}
main().catch((err: unknown) => {
  new Logger().error('O servidor não pôde iniciar', { reason: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
