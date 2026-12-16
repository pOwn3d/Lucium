// The stand-in native host of the engine checks (compat/native-host-probe/host.cjs) behind a program the system can start by its path: a shell script, or
// a batch file on Windows, where hosts are registered that way.

import { execFileSync } from 'node:child_process'
import { chmodSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** The command of the system that says where Node is. */
function whereNode(): string {
  return process.platform === 'win32' ? execFileSync('where', ['node'], { encoding: 'utf8' }) : execFileSync('/bin/sh', ['-c', 'command -v node'], { encoding: 'utf8' })
}

/** The Node of the machine, or '' when there is none: the packaged application has the RunAsNode fuse off and cannot play the interpreter. */
function nodeOnPath(find: () => string): string {
  try {
    return find().split(/\r?\n/)[0]!.trim()
  } catch (error) {
    console.warn('[smoke] no Node on the PATH, the development binary plays the interpreter of the stand-in host:', (error as Error).message)
    return ''
  }
}

/** Writes the program that runs `script` into `dir`, as `<name>.sh` or `<name>.cmd`, and answers its path: what a host manifest names. */
export function writeStandInHost(dir: string, name: string, script: string, find: () => string = whereNode): string {
  const node = nodeOnPath(find)
  const windows = process.platform === 'win32'
  const file = join(dir, `${name}.${windows ? 'cmd' : 'sh'}`)
  const content = windows
    ? `@echo off\r\n${node ? '' : 'set ELECTRON_RUN_AS_NODE=1\r\n'}"${node || process.execPath}" "${script}" %*\r\n`
    : `#!/bin/sh\n${node ? `exec '${node}'` : `ELECTRON_RUN_AS_NODE=1 exec '${process.execPath}'`} '${script}' "$@"\n`
  writeFileSync(file, content)
  chmodSync(file, 0o755)
  return file
}

/** One line per process of the machine, `<pid> <command line>`. Windows has no `ps`: the list comes from CIM. */
export function processLines(): string[] {
  const listed = process.platform === 'win32'
    ? execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.CommandLine)" }'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
    : execFileSync('ps', ['-axo', 'pid=,command='], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
  return listed.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
}
