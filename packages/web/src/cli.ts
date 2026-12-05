import { repoRoot } from '@bugtrail/core';
import { startServer } from './server.js';

async function main() {
  const args = process.argv.slice(2);
  let cwd = process.cwd();
  let port = 0;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--cwd') cwd = args[++i];
    else if (args[i] === '--port') port = Number(args[++i]);
    else if (args[i] === '--help' || args[i] === '-h') {
      console.log('Usage: bugtrail-web [--cwd <path>] [--port <n>]');
      return;
    }
  }
  const root = (await repoRoot(cwd)) ?? cwd;
  const { server, port: actual } = await startServer({ root, port });
  console.log(`BugTrail web UI: http://127.0.0.1:${actual}/`);
  console.log(`Root: ${root}`);
  process.on('SIGINT', () => { server.close(() => process.exit(0)); });
}

main().catch(err => { console.error('bugtrail-web:', err?.message ?? err); process.exit(1); });
