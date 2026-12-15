// The permissions of the site on show: each answer the site was given, with the choice "Demander / Autoriser / Bloquer" in place
// and "Oublier"; the camera and the microphone are always there, to be answered before a page asks. The answer for every site (notifications only) is
// named as what stands when the site has none. Nothing is decided here: a choice is one `permission/set` (or `container/permission`) of the panel.

import type { PermissionDecision } from '@shared/model'
import { decisionOfChoice, permissionName, type SitePermissionRow } from '@shared/permissions'
import { t } from '@shared/i18n'
import { Icon } from './ui/Icon'
import { Select } from './ui/Select'

/** The disc of the row: a check for an answer that lets the site, a cross for one that does not, a camera while the question is still to be asked. */
const ICON_OF = { allow: 'check', deny: 'close', ask: 'video' } as const

const choiceOf = (decision: PermissionDecision | undefined): 'allow' | 'deny' | 'ask' => decision ?? 'ask'
const decisionName = (decision: PermissionDecision): string => (decision === 'allow' ? t('site-panel.autorise') : t('site-panel.refuse'))

export function SitePermissionRows({ rows, onDecide }: { rows: readonly SitePermissionRow[]; onDecide: (permission: string, decision: PermissionDecision | null) => void }) {
  return (
    <>
      {rows.map((row) => {
        const effective = row.own ?? row.everywhere
        const name = permissionName(row.permission)
        return (
          <div key={row.permission} className="scc-perm">
            <span className={`scc-badge ${effective === 'allow' ? 'on' : ''}`}>
              <Icon name={ICON_OF[effective ?? 'ask']} />
            </span>
            <span className="scc-setting-text">
              <strong>{name}</strong>
              <span>
                {row.own !== undefined ? decisionName(row.own) : row.everywhere !== undefined ? t('site-panel.comme-partout-decision', { decision: decisionName(row.everywhere) }) : t('site-panel.demander-a-chaque-fois')}
                {row.own !== undefined && (
                  <>
                    {' · '}
                    <button type="button" className="scc-perm-forget" aria-label={t('site-panel.oublier-name', { name })} onClick={() => onDecide(row.permission, null)}>
                      {t('site-panel.oublier')}
                    </button>
                  </>
                )}
              </span>
            </span>
            <Select<'allow' | 'deny' | 'ask'>
              className="scc-perm-choice"
              label={t('site-panel.reponse-pour-ce-site-name', { name })}
              value={choiceOf(row.own)}
              onChange={(choice) => onDecide(row.permission, decisionOfChoice(choice))}
              options={[
                { value: 'ask', label: row.everywhere !== undefined ? t('site-panel.comme-partout') : t('site-panel.demander') },
                { value: 'allow', label: t('site-panel.autoriser') },
                { value: 'deny', label: t('site-panel.bloquer') }
              ]}
            />
          </div>
        )
      })}
    </>
  )
}
