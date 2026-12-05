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
  const root = await repoRoot(cwd);
  if (!root) {
    console.error(
      `bugtrail-web: ${cwd} is not inside a git repository.\n` +
      `BugTrail is git-native: the trail lives in .bugtrail/ inside a repo.\n` +
      `Fix it by either:\n` +
      `  - running "git init" in ${cwd} (or a parent folder), or\n` +
      `  - passing --cwd <path> pointing at a folder inside an existing git repo.`
    );
    process.exit(1);
  }
  const { server, port: actual } = await startServer({ root, port });
  console.log(`BugTrail web UI: http://127.0.0.1:${actual}/`);
  console.log(`Root: ${root}`);
  process.on('SIGINT', () => { server.close(() => process.exit(0)); });
}

main().catch(err => { console.error('bugtrail-web:', err?.message ?? err); process.exit(1); });
