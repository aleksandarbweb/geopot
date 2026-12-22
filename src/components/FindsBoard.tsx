import { countrySheets, completedStamps, guideEntryById, lithologyCabinet } from '../lib/finds'
import type { AppStore, CountryOption, Place } from '../types'

interface FindsBoardProps {
  store: AppStore
  countryOptions: CountryOption[]
  places: Place[]
  onOpenGuide: (guideId: string) => void
}

export function FindsBoard({ store, countryOptions, places, onOpenGuide }: FindsBoardProps) {
  const stamps = completedStamps(store, countryOptions, places)
  const sheets = countrySheets(store, countryOptions)
  const cabinet = lithologyCabinet(store)
  const filledRocks = cabinet.filter((slot) => slot.count > 0).length

  return (
    <div className="panel finds-board">
      <h2>Finds</h2>
      <p className="muted">Survey stamps from completed places. Rock credit comes only from curated geology.</p>

      <section className="finds-section">
        <h3>Survey stamps</h3>
        {stamps.length === 0 ? (
          <p className="muted">Complete a place from its details to stamp it here. Wishlist marks stay in the log.</p>
        ) : (
          <div className="stamp-grid">
            {stamps.map((stamp) => (
              <article className="survey-stamp" key={stamp.placeId}>
                <strong>{stamp.name}</strong>
                <p className="faint">{stamp.countryName}</p>
                <p className="stamp-meta">
                  <span>{stamp.date}</span>
                  <span>{stamp.elevation != null ? `${stamp.elevation} m` : 'Elevation unknown'}</span>
                </p>
                {stamp.rock && (
                  <p className="stamp-rock">{stamp.rock}</p>
                )}
                {stamp.guideIds[0] && (
                  <button className="ghost-btn stamp-guide" type="button" onClick={() => onOpenGuide(stamp.guideIds[0])}>
                    Field note: {guideEntryById(stamp.guideIds[0])?.title ?? 'Field reference'}
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="finds-section">
        <h3>Country sheets</h3>
        {sheets.length === 0 ? (
          <p className="muted">Mark a country Visited or Wishlist from the atlas to open a survey sheet.</p>
        ) : (
          <div className="country-sheets">
            {sheets.map((sheet) => (
              <article className="country-sheet" key={sheet.code}>
                <strong>{sheet.name}</strong>
                <p className="faint">{sheet.code} · {sheet.mark === 'visited' ? 'Visited' : 'Wishlist'}</p>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="finds-section">
        <h3>Lithology cabinet</h3>
        <p className="faint">{filledRocks} of {cabinet.length} curated rock types recorded. Lookup peaks never fill a slot.</p>
        <div className="lithology-cabinet">
          {cabinet.map((slot) => (
            <article className={`lithology-slot${slot.count > 0 ? ' is-filled' : ''}`} key={slot.rock}>
              <strong>{slot.rock}</strong>
              <b>{slot.count}</b>
              {slot.count > 0 && slot.guideIds[0] && (
                <button className="ghost-btn" type="button" onClick={() => onOpenGuide(slot.guideIds[0])}>
                  {guideEntryById(slot.guideIds[0])?.title ?? 'Field note'}
                </button>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
