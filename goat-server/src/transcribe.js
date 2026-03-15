/**
 * Transcription service using faster-whisper (already installed)
 * Wraps Python faster-whisper via child_process
 */

import { execSync } from 'child_process'
import { writeFileSync, unlinkSync, existsSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

const WHISPER_SCRIPT = `
import sys
from faster_whisper import WhisperModel
model = WhisperModel("tiny", device="cpu", compute_type="int8")
segments, info = model.transcribe(sys.argv[1])
print(" ".join(s.text.strip() for s in segments))
`

export function transcribeAudio(audioBuffer, mimetype = 'audio/ogg') {
  const ext = mimetype.includes('ogg') ? '.ogg'
             : mimetype.includes('mp3') ? '.mp3'
             : mimetype.includes('wav') ? '.wav'
             : '.audio'

  const tmpIn  = join(tmpdir(), `goat-agent-${Date.now()}${ext}`)
  const pyFile = join(tmpdir(), 'whisper_run.py')

  try {
    writeFileSync(tmpIn, audioBuffer)
    writeFileSync(pyFile, WHISPER_SCRIPT)

    const result = execSync(`python3 ${pyFile} ${tmpIn}`, {
      timeout: 60000,
      encoding: 'utf-8',
    })

    return result.trim()
  } finally {
    if (existsSync(tmpIn))  unlinkSync(tmpIn)
    if (existsSync(pyFile)) unlinkSync(pyFile)
  }
}
