// What the Windows registry says about the installed browsers: each registers under `Clients\StartMenuInternet\<its key>`, with the command that
// opens it in `shell\open\command`. The key's name is not used (some browsers add a suffix of their own to it): the executable's path is.

/**
 * The executables the commands of a `reg export` of StartMenuInternet start. Only a plain string is read (not `hex(2):…`), and only a local path:
 * any program of the user can write the registry, and a network path would make the machine sign in to another one.
 */
export function startMenuExecutables(exportText: string): string[] {
  const found: string[] = []
  let inCommand = false
  for (const line of exportText.split(/\r?\n/)) {
    if (line.startsWith('[')) {
      inCommand = /\\shell\\open\\command\]$/i.test(line)
      continue
    }
    const value = inCommand ? /^@="((?:[^"\\]|\\.)*)"\s*$/.exec(line)?.[1]?.replace(/\\(["\\])/g, '$1') : undefined
    // `"C:\…\a.exe" --flag`, or the same without quotes.
    const path = value === undefined ? undefined : (/^"([^"]+)"/.exec(value)?.[1] ?? /^(.+?\.exe)(?=\s|$)/i.exec(value)?.[1])
    if (path !== undefined && /^[A-Za-z]:\\[^\0]+\.exe$/i.test(path)) found.push(path)
  }
  return found
}
