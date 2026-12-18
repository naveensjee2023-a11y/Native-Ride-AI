import 'dotenv/config'
import { createApp } from './app.js'
import { createDatabase } from './db.js'

const port = Number(process.env.PORT ?? '3000')
const host = process.env.HOST ?? '127.0.0.1'

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.')
}

const db = createDatabase()
const server = createApp(db).listen(port, host, () => {
  console.log(`NativeRide API listening on http://${host}:${port}`)
})

function shutdown() {
  server.close(() => {
    db.close()
    process.exit(0)
  })
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
