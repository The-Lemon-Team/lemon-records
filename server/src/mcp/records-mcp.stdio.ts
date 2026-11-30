import * as readline from 'node:readline';

const API_BASE = (process.env.RECORDS_API_URL || 'http://127.0.0.1:3040/api').replace(/\/+$/, '');

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const res = await fetch(`${API_BASE}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: trimmed,
    });
    process.stdout.write((await res.text()) + '\n');
  } catch (err) {
    process.stdout.write(
      JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32000, message: String(err) } }) + '\n',
    );
  }
});
