// « Thème » in the bar of the reader (board LT01): the popover of the themes, the sheet that makes or changes one, with its live preview in the
// article behind, and the menu of a theme of the person. The source returned here is part of the script of the pill (reader-pill.ts) and uses its
// `prefs`, `apply`, `send`, `root` and `pill`. Every text goes into the page with `textContent` or as a value, never as markup.

import { getLanguage, t } from './i18n'
import { pageTokens } from './page-tokens'
import {
  READER_BUILTIN_COLOURS,
  READER_BUILTIN_IDS,
  READER_LINK_CONTRAST,
  READER_TEXT_CONTRAST,
  READER_THEMES_MAX,
  READER_THEME_FONTS,
  READER_THEME_LINE_MAX,
  READER_THEME_LINE_MIN,
  READER_THEME_NAME_MAX,
  READER_THEME_SIZE_MAX,
  READER_THEME_SIZE_MIN,
  READER_THEME_WIDTHS,
  readerColourTools,
  type ReaderTheme
} from './reader-theme'

/** The person's themes as the page starts with them; `editable` is false where nothing may be kept (a private window). */
export interface ReaderThemeState {
  themes: ReaderTheme[]
  editable: boolean
}

const texts = () => ({
  title: t('reader.theme-titre'),
  builtins: { light: t('reader.theme-clair'), sepia: t('reader.theme-sepia'), gray: t('reader.theme-gris'), night: t('reader.theme-sombre'), contrast: t('reader.theme-nuit') },
  create: t('reader.theme-nouveau'),
  edit: t('reader.theme-modifier', { name: '{name}' }),
  full: t('reader.theme-complet', { count: READER_THEMES_MAX }),
  newSheet: t('reader.theme-feuille-nouveau'),
  editSheet: t('reader.theme-feuille-modifier'),
  name: t('reader.theme-nom'),
  defaultName: t('reader.theme-nom-par-defaut'),
  copy: t('reader.theme-copie', { name: '{name}' }),
  bg: t('reader.theme-fond'),
  fg: t('reader.theme-texte'),
  link: t('reader.theme-liens'),
  hex: t('reader.theme-code', { label: '{label}' }),
  font: t('reader.theme-police'),
  fonts: { serif: t('reader.theme-police-serif'), sans: t('reader.theme-police-sans'), mono: t('reader.theme-police-mono') },
  size: t('reader.theme-taille'),
  points: t('reader.theme-points', { size: '{size}' }),
  line: t('reader.interligne'),
  width: t('reader.theme-largeur'),
  widths: { narrow: t('reader.theme-etroite'), normal: t('reader.theme-moyenne'), wide: t('reader.theme-large') },
  readability: t('reader.theme-lisibilite'),
  ok: t('reader.theme-contraste', { text: '{text}', link: '{link}' }),
  paleText: t('reader.theme-texte-pale', { ratio: '{ratio}' }),
  paleLink: t('reader.theme-liens-pales', { ratio: '{ratio}' }),
  needText: t('reader.theme-exige-texte'),
  needLink: t('reader.theme-exige-liens'),
  use: t('reader.theme-utiliser', { colour: '{colour}', ratio: '{ratio}' }),
  cancel: t('reader.theme-annuler'),
  save: t('reader.theme-enregistrer'),
  rename: t('reader.theme-renommer'),
  duplicate: t('reader.theme-dupliquer'),
  remove: t('reader.theme-supprimer')
})

export function readerThemeScript(state: ReaderThemeState): string {
  // `<` is escaped: a name of the person's cannot close the script.
  const json = (value: unknown): string => JSON.stringify(value).replace(/</g, '\\u003c')
  return `
  const T = ${json(texts())};
  const BUILTINS = ${json(READER_BUILTIN_IDS)};
  const COLOURS = ${json(READER_BUILTIN_COLOURS)};
  const tools = (${readerColourTools.toString()})();
  const EDITABLE = ${json(state.editable)};
  const number = new Intl.NumberFormat(${json(getLanguage())}, { maximumFractionDigits: 1 });
  // Cut down, never up: « 4,5 » must not be said of a ratio that is refused.
  const ratioText = (value) => number.format(Math.floor(value * 10) / 10);
  let themes = ${json(state.themes)};
  let draft = null;
  let popover = null;
  let sheet = null;
  let menu = null;
  const own = (ref) => themes.find((theme) => 'u:' + theme.id === ref);
  const make = (tag, props, children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) node.setAttribute(key, value);
    for (const child of children || []) node.append(child);
    return node;
  };
  const button = (text, cls, act) => {
    const node = make('button', { type: 'button', class: cls }, [text]);
    node.addEventListener('click', act);
    return node;
  };
  const mix = (a, b, part) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * part + parseInt(b.slice(i, i + 2), 16) * (1 - part)).toString(16).padStart(2, '0')).join('');
  // The colours and the typography of a theme of the person, written on <html>; taken off again for a theme of Lucium.
  const paint = () => {
    const theme = draft || own(prefs.theme);
    const values = theme ? {
      '--bg': theme.bg,
      '--fg': theme.fg,
      '--link': theme.link,
      '--muted': tools.passing(mix(theme.fg, theme.bg, 0.75).toUpperCase(), theme.bg, ${READER_TEXT_CONTRAST}),
      '--line': mix(theme.fg, theme.bg, 0.18),
      '--quote': mix(theme.fg, theme.bg, 0.3),
      '--code': mix(theme.fg, theme.bg, 0.07),
      '--tsize': theme.size + 'px',
      '--tlh': String(theme.lineHeight),
      'color-scheme': tools.ratio(theme.bg, '#FFFFFF') > tools.ratio(theme.bg, '#000000') ? 'dark' : 'light'
    } : {};
    for (const key of ['--bg', '--fg', '--link', '--muted', '--line', '--quote', '--code', '--tsize', '--tlh', 'color-scheme']) {
      if (key in values) root.style.setProperty(key, values[key]);
      else root.style.removeProperty(key);
    }
  };
  const openButton = () => pill.querySelector('[data-k="themes"]');
  const tellPanel = () => send('panel:' + (popover || sheet || drawer ? '1' : '0'));
  const choose = (ref) => {
    const next = prefs.theme === ref ? 'auto' : ref;
    const theme = own(next);
    // A theme of the person brings its typography; leaving one gives the reader's own back.
    const typography = theme ? { font: theme.font, width: theme.width, size: 0, lineHeight: 'normal' } : own(prefs.theme) ? { font: 'serif', width: 'normal', size: 0, lineHeight: 'normal' } : {};
    prefs = Object.assign({}, prefs, typography, { theme: next });
    apply();
    renderPopover();
    send(JSON.stringify(prefs));
  };
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (v) => v.toString(16).padStart(2, '0')).join('');
  const copyName = (name) => T.copy.replace('{name}', name).slice(0, ${READER_THEME_NAME_MAX});
  const closeMenu = () => {
    if (menu) menu.remove();
    menu = null;
  };
  const closePopover = () => {
    closeMenu();
    if (popover) popover.remove();
    popover = null;
    const open = openButton();
    if (open) open.setAttribute('aria-expanded', 'false');
  };
  const closeSheet = () => {
    if (!sheet) return;
    sheet.remove();
    sheet = null;
    draft = null;
    apply();
    const open = openButton();
    if (open) open.focus();
  };
  const keep = (theme, use) => {
    themes = themes.some((other) => other.id === theme.id) ? themes.map((other) => (other.id === theme.id ? theme : other)) : themes.concat([theme]);
    if (use) prefs = Object.assign({}, prefs, { theme: 'u:' + theme.id, font: theme.font, width: theme.width, size: 0, lineHeight: 'normal' });
  };
  const duplicate = (theme) => {
    if (themes.length >= ${READER_THEMES_MAX}) return;
    const copy = Object.assign({}, theme, { id: newId(), name: copyName(theme.name) });
    keep(copy, false);
    renderPopover();
    send('theme:' + JSON.stringify({ save: copy, use: false, open: true }));
  };
  const remove = (theme) => {
    themes = themes.filter((other) => other.id !== theme.id);
    if (prefs.theme === 'u:' + theme.id) prefs = Object.assign({}, prefs, { theme: 'auto', font: 'serif', width: 'normal', size: 0, lineHeight: 'normal' });
    apply();
    renderPopover();
    send('theme:' + JSON.stringify({ delete: theme.id, open: true }));
  };
  const openMenu = (theme, at) => {
    closeMenu();
    const item = (text, act) => {
      const node = button(text, 'rth-item', () => { closeMenu(); act(); });
      node.setAttribute('role', 'menuitem');
      return node;
    };
    const copy = item(T.duplicate, () => duplicate(theme));
    copy.disabled = themes.length >= ${READER_THEMES_MAX};
    menu = make('div', { class: 'rth rth-menu', role: 'menu', 'aria-label': theme.name }, [item(T.rename, () => openSheet(theme, false)), copy, item(T.remove, () => remove(theme))]);
    document.body.append(menu);
    menu.style.left = Math.max(8, Math.min(at.x, root.clientWidth - 180)) + 'px';
    menu.style.top = Math.max(8, Math.min(at.y, root.clientHeight - 130)) + 'px';
    menu.firstChild.focus();
  };
  const tile = (ref, label, colours, theme) => {
    const swatch = make('span', { class: 'rth-aa', 'aria-hidden': 'true' }, ['Aa']);
    swatch.style.background = colours.bg;
    swatch.style.color = colours.fg;
    const node = make('button', { type: 'button', class: 'rth-tile', 'data-ref': ref, 'aria-pressed': String(prefs.theme === ref) }, [swatch, make('span', { class: 'rth-label' }, [label])]);
    node.addEventListener('click', () => choose(ref));
    if (theme && EDITABLE) node.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      const box = node.getBoundingClientRect();
      openMenu(theme, { x: event.clientX || box.left, y: event.clientY || box.bottom });
    });
    return node;
  };
  const renderPopover = () => {
    if (!popover) return;
    const focused = document.activeElement && popover.contains(document.activeElement) ? document.activeElement.getAttribute('data-ref') : null;
    popover.textContent = '';
    popover.append(make('h2', {}, [T.title]));
    popover.append(make('div', { class: 'rth-tiles' }, BUILTINS.map((id) => tile(id, T.builtins[id], COLOURS[id], null)).concat(themes.map((theme) => tile('u:' + theme.id, theme.name, theme, theme)))));
    if (EDITABLE) {
      const current = own(prefs.theme);
      const source = current || (BUILTINS.includes(prefs.theme) ? Object.assign({ name: T.builtins[prefs.theme] }, COLOURS[prefs.theme]) : null);
      const create = button(T.create, 'rth-link rth-new', () => openSheet(null, false));
      if (themes.length >= ${READER_THEMES_MAX}) {
        create.disabled = true;
        create.title = T.full;
      }
      const foot = make('div', { class: 'rth-foot' }, [create]);
      // A theme of Lucium is not changed: « Modifier » opens a copy of it.
      if (source && (current || themes.length < ${READER_THEMES_MAX})) foot.append(button(T.edit.replace('{name}', source.name), 'rth-link rth-edit', () => openSheet(source, !current)));
      popover.append(foot);
      if (themes.length >= ${READER_THEMES_MAX}) popover.append(make('p', { class: 'rth-note' }, [T.full]));
    }
    if (focused) {
      const again = popover.querySelector('[data-ref="' + focused + '"]');
      if (again) again.focus();
    }
  };
  const togglePopover = () => {
    if (popover) closePopover();
    else {
      closeSheet();
      popover = make('div', { class: 'rth rth-pop', role: 'dialog', 'aria-label': T.title });
      document.body.append(popover);
      renderPopover();
      openButton().setAttribute('aria-expanded', 'true');
      const first = popover.querySelector('[aria-pressed="true"]') || popover.querySelector('button');
      if (first) first.focus();
    }
    tellPanel();
  };
  const openSheet = (source, asCopy) => {
    closePopover();
    const base = source || own(prefs.theme) || COLOURS[prefs.theme] || COLOURS.light;
    const edited = source && !asCopy;
    const theme = {
      id: edited ? source.id : newId(),
      name: edited ? source.name : source ? copyName(source.name) : T.defaultName,
      bg: base.bg,
      fg: base.fg,
      link: base.link,
      font: base.font || (prefs.font === 'sans' ? 'sans' : 'serif'),
      size: base.size || 20,
      lineHeight: base.lineHeight || 1.6,
      width: base.width || prefs.width
    };
    const rows = make('div', { class: 'rth-body' });
    const row = (label, controls) => rows.append(make('div', { class: 'rth-row' }, [make('span', { class: 'rth-k' }, [label])].concat(controls)));
    const readability = make('span', { class: 'rth-read', role: 'status' });
    const need = make('p', { class: 'rth-need' });
    const suggest = make('button', { type: 'button', class: 'rth-suggest' });
    const save = button(T.save, 'rth-btn rth-primary', () => {
      if (save.disabled) return;
      const kept = Object.assign({}, theme, { name: theme.name.trim() });
      keep(kept, true);
      closeSheet();
      send('theme:' + JSON.stringify({ save: kept, use: true, open: false }));
    });
    let proposed = null;
    const update = () => {
      const text = tools.ratio(theme.fg, theme.bg);
      const link = tools.ratio(theme.link, theme.bg);
      const paleText = text < ${READER_TEXT_CONTRAST};
      const paleLink = link < ${READER_LINK_CONTRAST};
      const key = paleText ? 'fg' : paleLink ? 'link' : null;
      proposed = key ? { key, colour: tools.passing(theme[key], theme.bg, key === 'fg' ? ${READER_TEXT_CONTRAST} : ${READER_LINK_CONTRAST}) } : null;
      readability.textContent = paleText ? T.paleText.replace('{ratio}', ratioText(text)) : paleLink ? T.paleLink.replace('{ratio}', ratioText(link)) : T.ok.replace('{text}', ratioText(text)).replace('{link}', ratioText(link));
      readability.classList.toggle('rth-bad', !!key);
      need.textContent = paleText ? T.needText : paleLink ? T.needLink : '';
      need.hidden = !key;
      suggest.hidden = !key;
      suggest.textContent = proposed ? T.use.replace('{colour}', proposed.colour).replace('{ratio}', ratioText(tools.ratio(proposed.colour, theme.bg))) : '';
      save.disabled = !!key || theme.name.trim() === '';
      // The article behind shows the colours that would pass: it can be read while a pale one is being chosen.
      draft = Object.assign({}, theme, {
        fg: paleText ? tools.passing(theme.fg, theme.bg, ${READER_TEXT_CONTRAST}) : theme.fg,
        link: paleLink ? tools.passing(theme.link, theme.bg, ${READER_LINK_CONTRAST}) : theme.link
      });
      apply();
    };
    const name = make('input', { type: 'text', class: 'rth-field rth-name', maxlength: '${READER_THEME_NAME_MAX}', 'aria-label': T.name });
    name.value = theme.name;
    name.addEventListener('input', () => { theme.name = name.value; update(); });
    row(T.name, [name]);
    const fields = {};
    for (const key of ['bg', 'fg', 'link']) {
      const swatch = make('input', { type: 'color', class: 'rth-swatch', 'data-colour': key, 'aria-label': T[key] });
      const hex = make('input', { type: 'text', class: 'rth-field rth-hex', 'data-hex': key, maxlength: '7', spellcheck: 'false', 'aria-label': T.hex.replace('{label}', T[key]) });
      const set = (value) => {
        theme[key] = value.toUpperCase();
        swatch.value = value.toLowerCase();
        hex.removeAttribute('aria-invalid');
        update();
      };
      swatch.addEventListener('input', () => { hex.value = swatch.value.toUpperCase(); set(swatch.value); });
      hex.addEventListener('input', () => {
        const value = hex.value.trim().replace(/^#?/, '#');
        if (/^#[0-9a-fA-F]{6}$/.test(value)) set(value);
        else hex.setAttribute('aria-invalid', 'true');
      });
      hex.addEventListener('change', () => { hex.value = theme[key]; hex.removeAttribute('aria-invalid'); });
      swatch.value = theme[key].toLowerCase();
      hex.value = theme[key];
      fields[key] = { swatch, hex, set };
      row(T[key], [swatch, hex]);
    }
    suggest.addEventListener('click', () => {
      if (!proposed) return;
      const field = fields[proposed.key];
      field.hex.value = proposed.colour;
      field.set(proposed.colour);
    });
    const segments = (key, values, labels) => {
      const group = make('span', { class: 'rth-seg', role: 'group', 'aria-label': key === 'font' ? T.font : T.width });
      for (const value of values) {
        const node = button(labels[value], '', () => {
          theme[key] = value;
          for (const other of group.children) other.setAttribute('aria-pressed', String(other === node));
          update();
        });
        node.setAttribute('data-' + key, value);
        node.setAttribute('aria-pressed', String(theme[key] === value));
        group.append(node);
      }
      return group;
    };
    const slider = (key, label, min, max, step, show) => {
      const input = make('input', { type: 'range', class: 'rth-range', 'data-range': key, min: String(min), max: String(max), step: String(step), 'aria-label': label });
      const value = make('span', { class: 'rth-value' }, [show(theme[key])]);
      input.value = String(theme[key]);
      input.setAttribute('aria-valuetext', show(theme[key]));
      input.addEventListener('input', () => {
        theme[key] = Number(input.value);
        value.textContent = show(theme[key]);
        input.setAttribute('aria-valuetext', value.textContent);
        update();
      });
      row(label, [input, value]);
    };
    row(T.font, [segments('font', ${json(READER_THEME_FONTS)}, T.fonts)]);
    slider('size', T.size, ${READER_THEME_SIZE_MIN}, ${READER_THEME_SIZE_MAX}, 1, (v) => T.points.replace('{size}', String(v)));
    slider('lineHeight', T.line, ${READER_THEME_LINE_MIN}, ${READER_THEME_LINE_MAX}, 0.1, (v) => number.format(v));
    row(T.width, [segments('width', ${json(READER_THEME_WIDTHS)}, T.widths)]);
    row(T.readability, [readability]);
    rows.append(need, suggest);
    const title = edited ? T.editSheet : T.newSheet;
    sheet = make('div', { class: 'rth rth-sheet', role: 'dialog', 'aria-label': title }, [
      make('h2', {}, [title]),
      rows,
      make('div', { class: 'rth-ft' }, [button(T.cancel, 'rth-btn rth-cancel', () => { closeSheet(); tellPanel(); }), save])
    ]);
    document.body.append(sheet);
    update();
    name.focus();
    tellPanel();
  };
  document.addEventListener('pointerdown', (event) => {
    if (menu && !menu.contains(event.target)) closeMenu();
    if (popover && !popover.contains(event.target) && !pill.contains(event.target) && !menu) {
      closePopover();
      tellPanel();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !(popover || sheet)) return;
    event.preventDefault();
    if (menu) { closeMenu(); return; }
    if (sheet) closeSheet();
    else {
      closePopover();
      const open = openButton();
      if (open) open.focus();
    }
    tellPanel();
  });
`
}

export const READER_THEME_STYLE = `
${pageTokens('.rth', ['--surface', '--surface-2', '--accent', '--danger', '--texte', '--texte-2', '--ligne', '--accent-doux', '--survol'])}
.rth{color-scheme:light dark;position:fixed;z-index:3;box-sizing:border-box;background:var(--surface);color:var(--texte);border-radius:12px;box-shadow:0 12px 32px rgb(0 0 0/.18),0 0 0 1px var(--ligne);font:13px/1.4 -apple-system,BlinkMacSystemFont,system-ui,sans-serif;letter-spacing:normal;word-spacing:normal}
.rth *{box-sizing:border-box}
.rth h2{margin:0 0 12px;font:600 13px/1.4 -apple-system,BlinkMacSystemFont,system-ui,sans-serif}
.rth button{border:0;background:transparent;color:inherit;font:inherit;cursor:pointer}
.rth button:disabled{opacity:.45;cursor:default}
.rth :focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.rth-pop{left:50%;bottom:70px;transform:translateX(-50%);width:min(440px,calc(100% - 24px));max-height:calc(100% - 90px);overflow:auto;padding:14px}
.rth-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(56px,1fr));gap:12px}
.rth button.rth-tile{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0;padding:0;font-size:11px;color:var(--texte-2)}
.rth-aa{display:flex;align-items:center;justify-content:center;width:52px;height:40px;border-radius:8px;box-shadow:inset 0 0 0 1px rgb(128 128 140/.45);font:17px Georgia,serif}
.rth-tile[aria-pressed=true] .rth-aa{box-shadow:0 0 0 2px var(--accent)}
.rth-label{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rth-foot{display:flex;justify-content:space-between;gap:12px;margin-top:12px;padding-top:8px;border-top:1px solid var(--ligne)}
.rth button.rth-link,.rth button.rth-suggest{padding:4px 0;color:var(--accent);text-align:left}
.rth-note{margin:8px 0 0;color:var(--texte-2)}
.rth-menu{width:172px;padding:5px}
.rth button.rth-item{display:block;width:100%;padding:6px 8px;border-radius:6px;text-align:left}
.rth button.rth-item:hover{background:var(--survol)}
.rth-sheet{right:16px;top:16px;width:min(430px,calc(100% - 32px));max-height:calc(100% - 86px);display:flex;flex-direction:column;padding:16px}
.rth-body{overflow:auto;padding:2px}
.rth-row{display:flex;align-items:center;gap:10px;min-height:34px}
.rth-k{flex:none;width:120px;color:var(--texte-2)}
.rth-field{padding:5px 8px;border:1px solid var(--ligne);border-radius:6px;background:var(--surface-2);color:var(--texte);font:inherit}
.rth-name{flex:1;min-width:0}
.rth-hex{width:90px;font-family:ui-monospace,Menlo,monospace}
.rth-hex[aria-invalid=true]{border-color:var(--danger)}
.rth-swatch{width:28px;height:28px;padding:0;border:0;background:transparent}
.rth-range{flex:1;min-width:0;accent-color:var(--accent)}
.rth-value{flex:none;width:48px;text-align:right;font-variant-numeric:tabular-nums}
.rth-seg{display:inline-flex;flex-wrap:wrap;gap:2px;padding:2px;border-radius:8px;background:var(--surface-2)}
.rth .rth-seg button{padding:4px 9px;border-radius:6px}
.rth .rth-seg button[aria-pressed=true]{background:var(--accent-doux);color:var(--accent)}
.rth-read.rth-bad,.rth-need{color:var(--danger)}
.rth-need{margin:6px 0 0}
.rth-ft{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}
.rth button.rth-btn{padding:6px 14px;border-radius:8px;background:var(--surface-2);box-shadow:inset 0 0 0 1px var(--ligne)}
.rth button.rth-primary{background:var(--accent);box-shadow:none;color:var(--surface);font-weight:600}
`
