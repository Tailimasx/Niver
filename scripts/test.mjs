// No Windows, uma pasta aberta como "c:\..." (minúsculo) faz o Vitest carregar duas cópias de si
// e falhar. Ajusta o caminho para a grafia real do disco antes de rodar.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';

const cwd = realpathSync.native(process.cwd());
const { status } = spawnSync(process.execPath, [`${cwd}/node_modules/vitest/vitest.mjs`, 'run', ...process.argv.slice(2)], {
  cwd,
  stdio: 'inherit',
});
process.exit(status ?? 1);
