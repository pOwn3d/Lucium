// The picture of a video Lucium comes with (its `.jpg` next to its `.mp4`), read as a blob URL: the still image of the sidebar and the poster of the
// Fond panel's preview.

import { builtinPosterFile, isBuiltinBackgroundFile, BUILTIN_BACKGROUND_IDS, builtinVideoFile } from '@shared/builtin-backgrounds'
import type { SpaceBackgroundMediaReply } from '@shared/space-background-media'
import { useEffect, useState } from 'react'

/** The blob URL of the picture, or null: a video of the user has none, and a picture that cannot be read is said in the console. */
export async function readBuiltinPoster(video: string): Promise<string | null> {
  if (!isBuiltinBackgroundFile(video)) return null
  const id = BUILTIN_BACKGROUND_IDS.find((each) => builtinVideoFile(each) === video)
  if (!id) return null
  try {
    const reply = (await window.lucium.spaceBackgroundMedia({ op: 'read', filename: builtinPosterFile(id) })) as SpaceBackgroundMediaReply
    if (reply.ok && reply.data && reply.mimeType) return URL.createObjectURL(new Blob([reply.data], { type: reply.mimeType }))
    console.warn(`[background] no picture for the video ${video}`)
  } catch (err) {
    console.warn(`[background] cannot read the picture of the video ${video}:`, err)
  }
  return null
}

/** The picture of the built-in video shown still, once read; released when it is no longer wanted. */
export function useStillPoster(video: string | null): string | null {
  const [poster, setPoster] = useState<string | null>(null)
  useEffect(() => {
    if (video === null) return
    let live = true
    let url: string | null = null
    void readBuiltinPoster(video).then((read) => {
      if (live) setPoster((url = read))
      else if (read) URL.revokeObjectURL(read)
    })
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
      setPoster(null)
    }
  }, [video])
  return poster
}
