import { t } from '@shared/i18n'
import { api } from './api'
import { Button } from './ui/controls'
import { Sheet } from './ui/surfaces'
import './update-offer.css'

/**
 * « Lucium {version} est disponible » (design handoff § 14): a sheet of 460 px with the update icon, two sentences (the version in use, the size of the download),
 * three points of the news at most, « Toutes les nouveautés » on the left of the foot (a text button) and « Plus tard » then « Télécharger et installer » on the right.
 * The window only says which of the three the person chose (`answerUpdateOffer`); the main process holds the offer and acts on it. Escape is « Plus tard ».
 */
export function UpdateOfferSheet({ version, current, size, points }: { version: string; current: string; size?: string; points: readonly string[] }) {
  const act = api()
  return (
    <Sheet
      width={460}
      name="update-offer"
      icon="update"
      title={t('update-offer.titre', { version })}
      onCancel={() => act.answerUpdateOffer('later')}
      footStart={
        <Button variant="text" onClick={() => act.answerUpdateOffer('notes')}>
          {t('update-offer.toutes-les-nouveautes')}
        </Button>
      }
      actions={
        <>
          <Button onClick={() => act.answerUpdateOffer('later')}>{t('menu-actions.plus-tard')}</Button>
          <Button variant="primary" autoFocus onClick={() => act.answerUpdateOffer('install')}>
            {t('app-update.telecharger-et-installer')}
          </Button>
        </>
      }
    >
      <div className="lu-sheet-form">
        <p>{size ? t('update-offer.texte', { current, size }) : t('update-offer.texte-sans-taille', { current })}</p>
        {points.length > 0 && (
          <ul className="update-offer-points" aria-label={t('update-offer.nouveautes')}>
            {points.map((point, index) => (
              // The same words can be said twice in the notes of a feed: the position keeps the lines apart.
              <li key={`${index}-${point}`}>{point}</li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  )
}
