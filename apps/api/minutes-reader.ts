import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export function readMinutes(bytes: Buffer, extension: string): Promise<string> {
  const script = fileURLToPath(new URL('./read_minutes.py', import.meta.url))
  return new Promise((resolve, reject) => {
    const child = execFile(
      'python3',
      ['-I', script, extension],
      {
        timeout: 18000,
        maxBuffer: 2 * 1024 * 1024,
        encoding: 'utf8', env: { NODE_ENV:process.env.NODE_ENV, PATH: process.env.PATH, LANG: 'C.UTF-8' },
      },
      (err, output) => {
        if (err)
          return reject(
            new Error(
              'The document reader could not finish. Try a smaller file.',
            ),
          )
        try {
          const result = JSON.parse(output)
          if (result.error || typeof result.text !== 'string')
            throw new Error(result.error || 'Unable to read the document.')
          resolve(result.text)
        } catch (error) {
          reject(error)
        }
      },
    )
    child.stdin!.on('error', () => {})
    child.stdin!.end(bytes)
  })
}
