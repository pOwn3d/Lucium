// The popover of proportions of a split view of two (SPEC § 18.5), opened from the divider by a double click or by Enter: a segmented choice
// 33/67 · 50/50 · 60/40 · 70/30, each with a drawing of the two panes (ui/ui.css, `.split-ratios`), and « Inverser les côtés ». It is drawn in the layer above the pages, hung from the handle of the divider; what each
// control does is decided in shared/split-bar.ts.

import { useEffect } from 'react'
import { t } from '@shared/i18n'
import type { PlusAnchor } from '@shared/plus-menu'
import type { Action } from '@shared/sidebar'
import { SPLIT_RATIO_CHOICES, hasRatioPicker, ratioChoiceAction, ratioChoiceOf, swapSidesAction } from '@shared/split-bar'
import { api, useSnapshot } from './api'
import { Button, Segmented } from './ui/controls'
import { Popover } from './ui/surfaces'

const OPTIONS = SPLIT_RATIO_CHOICES.map((choice) => ({ value: choice.value as string, label: choice.label }))

export function SplitRatios({ splitId, anchor }: { splitId: string; anchor: PlusAnchor }) {
  const snapshot = useSnapshot()
  const act = api()
  const split = snapshot?.state.splits.find((candidate) => candidate.id === splitId)
  const usable = split !== undefined && hasRatioPicker(split)
  // The split view was closed, or took a third pane, while the popover was open: it has nothing left to set.
  useEffect(() => {
    if (snapshot && !usable) act.closeOverlay()
  }, [snapshot, usable, act])
  if (!split || !usable) return null
  const run = (action: Action | null): void => {
    if (action) void act.dispatch(action)
  }
  const title = t('split-bar.proportions-des-volets')
  return (
    <Popover anchor={anchor} side="right" align="center" narrow title={title} onClose={() => act.closeOverlay()}>
      <div className="split-ratios">
        <Segmented label={title} options={OPTIONS} value={ratioChoiceOf(split) ?? ''} onChange={(value) => run(ratioChoiceAction(split, value))} />
      </div>
      <Button icon="swap" dataAction="split-swap-sides" onClick={() => run(swapSidesAction(split))}>
        {t('split-bar.inverser-les-cotes')}
      </Button>
    </Popover>
  )
}
