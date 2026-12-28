// The phrases that are long enough and still guessed first: a few characters repeated, a run of the keyboard or of the alphabet, or one of the
// best known long passwords. This is not a strength meter: it only refuses what an offline guesser tries before anything else.

const RUNS = ['01234567890123456789012345678901234567890', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiopasdfghjklzxcvbnm', 'azertyuiopqsdfghjklmwxcvbn']

const COMMON = new Set([
  'password1234', 'password12345', 'password123456', 'passwordpassword', 'motdepasse123', 'motdepasse1234', 'contraseña123', 'contrasena1234',
  'qwertyuiop123', 'azertyuiop123', 'qwerty123456', 'azerty123456', '123456qwerty', '123456azerty', '1q2w3e4r5t6y', '1qaz2wsx3edc', 'a1b2c3d4e5f6',
  'iloveyou1234', 'iloveyouiloveyou', 'welcome12345', 'adminadmin123', 'letmein123456', 'trustno1trustno1', 'jetaimejetaime', 'correcthorsebatterystaple'
])

export function isTrivialPhrase(phrase: string): boolean {
  const text = phrase.normalize('NFKC').toLowerCase()
  if (new Set(text).size < 5) return true
  // One short unit written over and over, the last time possibly cut.
  for (let size = 1; size <= 6; size++) if (text.slice(size) === text.slice(0, -size)) return true
  const backwards = [...text].reverse().join('')
  return COMMON.has(text) || RUNS.some((run) => run.includes(text) || run.includes(backwards))
}
