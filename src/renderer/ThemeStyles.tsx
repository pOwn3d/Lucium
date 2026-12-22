// « Mes styles » of the theme panel: the themes the person kept under a name. Saving and renaming go to the reducer, the files to the shell (which
// shows the dialogs and reads them); choosing a style applies it to the space like any theme of the panel.

import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { t } from '@shared/i18n'
import type { SpaceTheme } from '@shared/theme'
import { encodeThemeCode, type ThemeRequest } from '@shared/theme-code'
import { THEME_STYLES_MAX, THEME_STYLE_NAME_MAX, themeStyleName, type ThemeStyle } from '@shared/theme-styles'
import { api } from './api'
import { SizedIcon } from './ui/SizedIcon'

/** The field open in the section: the name of a new style (`id` null) or the new name of one. */
type Naming = { id: string | null; value: string }

export interface ThemeStylesProps {
  styles: readonly ThemeStyle[]
  /** The theme shown by the panel: what « Enregistrer ce thème » keeps. */
  theme: SpaceTheme
  choose: (theme: SpaceTheme) => void
  preview: (theme: SpaceTheme) => void
  endPreview: () => void
}

const swatch = (theme: SpaceTheme): CSSProperties => ({ background: theme.baseColors[0] })

export function ThemeStyles({ styles, theme, choose, preview, endPreview }: ThemeStylesProps) {
  const [naming, setNaming] = useState<Naming | null>(null)
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null)
  const field = useRef<HTMLInputElement>(null)
  const section = useRef<HTMLElement>(null)
  const noticeId = useId()
  // Where the keyboard goes once the field is gone: back to the button that opened it.
  const back = useRef<string | null>(null)

  const open = naming !== null
  const openId = naming?.id
  useEffect(() => {
    if (open) return field.current?.select()
    if (back.current === null) return
    section.current?.querySelector<HTMLElement>(`[data-opens="${back.current}"]`)?.focus()
    back.current = null
  }, [open, openId])

  const full = styles.length >= THEME_STYLES_MAX
  const current = encodeThemeCode(theme)
  const failed = (what: string, error: unknown) => {
    console.warn(`[styles] ${what} failed:`, error)
    setNotice({ text: t('theme-editor.l-action-n-a-pas-abouti'), ok: false })
  }
  const start = (next: Naming) => {
    back.current = next.id ?? 'new'
    setNotice(null)
    setNaming(next)
  }
  const stop = () => {
    setNotice(null)
    setNaming(null)
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!naming) return
    const name = themeStyleName(naming.value)
    if (name === null) return setNotice({ text: t('theme-styles.le-nom-doit-faire', { max: THEME_STYLE_NAME_MAX }), ok: false })
    stop()
    void api()
      .dispatch(naming.id === null ? { type: 'style/add', name, theme } : { type: 'style/rename', id: naming.id, name })
      .catch((error: unknown) => failed('saving a style', error))
  }
  // The shell owns the dialogs and the files: it answers with the sentence to show (nothing when the person closed the dialog).
  const file = (request: Extract<ThemeRequest, { kind: 'export-style' | 'import-style' }>) => {
    setNotice(null)
    void api()
      .themeCode(request)
      .then((reply) => reply.message && setNotice({ text: reply.message, ok: reply.ok }))
      .catch((error: unknown) => failed(request.kind, error))
  }

  const said = notice && (
    <p id={noticeId} className={`tp-note ${notice.ok ? '' : 'warning'}`} role="status">
      {notice.text}
    </p>
  )

  const nameForm = (value: string, label: string) => (
    <>
      <form className="tp-style-form" onSubmit={submit}>
        <input
          ref={field}
          className="tk-field"
          value={value}
          aria-label={label}
          aria-invalid={notice && !notice.ok ? true : undefined}
          aria-describedby={notice ? noticeId : undefined}
          spellCheck={false}
          onChange={(event) => setNaming((was) => was && { ...was, value: event.target.value })}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            // Prevented: Escape closes the field, not the whole panel (which would also give the old theme back).
            event.preventDefault()
            stop()
          }}
        />
        <button type="submit" className="tk-btn">
          {t('theme-styles.enregistrer')}
        </button>
        <button type="button" className="tk-btn quiet" onClick={stop}>
          {t('theme-styles.annuler')}
        </button>
      </form>
      {said}
    </>
  )

  return (
    <section ref={section} className="tp-styles" aria-label={t('theme-styles.mes-styles')}>
      <div className="tp-label">
        {t('theme-styles.mes-styles')} {styles.length > 0 && <span className="tp-n">· {styles.length}/{THEME_STYLES_MAX}</span>}
        <span className="tp-spacer" />
        <button type="button" className="tp-link tp-all" data-opens="new" disabled={full} onClick={() => start({ id: null, value: t('theme-styles.style-n', { n: styles.length + 1 }) })}>
          {t('theme-styles.enregistrer-ce-theme')}
        </button>
      </div>
      {naming?.id === null && nameForm(naming.value, t('theme-styles.nom-du-nouveau-style'))}
      {styles.length === 0 ? (
        <p className="tp-hint">{t('theme-styles.aucun-style')}</p>
      ) : (
        <ul className="tp-style-list">
          {styles.map((style) => (
            <li key={style.id}>
              {naming?.id === style.id ? (
                nameForm(naming.value, t('theme-styles.nouveau-nom-de-name', { name: style.name }))
              ) : (
                <div className="tp-style">
                  <button type="button" className="tp-theme" aria-pressed={encodeThemeCode(style.theme) === current} onMouseEnter={() => preview(style.theme)} onMouseLeave={endPreview} onFocus={() => preview(style.theme)} onBlur={endPreview} onClick={() => choose(style.theme)}>
                    <i style={swatch(style.theme)} aria-hidden="true" />
                    <span>{style.name}</span>
                  </button>
                  <button type="button" className="tk-btn quiet tp-style-act" data-opens={style.id} title={t('theme-styles.renommer-name', { name: style.name })} aria-label={t('theme-styles.renommer-name', { name: style.name })} onClick={() => start({ id: style.id, value: style.name })}>
                    <SizedIcon name="rename" size={14} />
                  </button>
                  <button type="button" className="tk-btn quiet tp-style-act" title={t('theme-styles.exporter-name', { name: style.name })} aria-label={t('theme-styles.exporter-name', { name: style.name })} onClick={() => file({ kind: 'export-style', styleId: style.id })}>
                    <SizedIcon name="upload" size={14} />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {full && <p className="tp-hint">{t('theme-styles.la-liste-est-pleine', { max: THEME_STYLES_MAX })}</p>}
      <div className="tp-links">
        <button type="button" className="tp-link" disabled={full} onClick={() => file({ kind: 'import-style' })}>
          {t('theme-styles.importer')}
        </button>
      </div>
      {!naming && said}
    </section>
  )
}
