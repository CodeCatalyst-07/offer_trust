import { spawn, type ChildProcess } from 'node:child_process';

// Runs the Vite dev server and the local API server together. Ctrl+C stops both.
const commands = [
  { name: 'web', args: ['run', 'dev:web'] },
  { name: 'api', args: ['run', 'dev:api'] },
] as const;

const children: ChildProcess[] = commands.map(({ name, args }) => {
  const child = spawn('npm', [...args], { stdio: 'inherit' });
  child.on('exit', (code) => {
    console.log(`[${name}] exited with code ${String(code)}`);
    shutdown(code ?? 1);
  });
  return child;
});

let stopping = false;
function shutdown(code: number): void {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill('SIGTERM');
  process.exitCode = code;
}

process.on('SIGINT', () => {
  shutdown(0);
});
process.on('SIGTERM', () => {
  shutdown(0);
});
