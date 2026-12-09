import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseEnv } from 'node:util'

export function loadServerEnv(root) {
  const values = {}
  for (const name of ['.env', '.env.local']) {
    if (name === '.env.local') Object.assign(values, process.env)
    try {
      Object.assign(values, parseEnv(readFileSync(join(root, name), 'utf8')))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
  return values
}
