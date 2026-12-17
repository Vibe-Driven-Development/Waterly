import { spawn } from 'node:child_process'
import { createServer } from 'vite'
import electron from 'electron'
const server = await createServer({ server: { host: '127.0.0.1' } })
await server.listen()
const child = spawn(electron, ['.'], {
  stdio: 'inherit',
  env: { ...process.env, WATERLY_DEV_URL: server.resolvedUrls.local[0] }
})
child.on('exit', async code => {
  await server.close()
  process.exitCode = code ?? 0
})
