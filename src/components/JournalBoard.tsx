import { useMemo, useState } from 'react'
import { FIELD_GUIDE } from '../data/fieldGuide'
import { countrySheets } from '../lib/finds'
import { exportStore, importStoreFile } from '../lib/storage'
import type { AppStore, CountryOption, HikeLogEntry } from '../types'
import { SearchIcon } from './Icons'

interface JournalBoardProps {
  store: AppStore
  countryOptions: CountryOption[]
  guideQuery: string
  importError: string | null
  onGuideQuery: (value: string) => void
  onOpenCountry: (code: string) => void
  onOpenHike: (hike: HikeLogEntry) => void
  onCountryNote: (code: string, note: string) => void
  onHikeNote: (placeId: string, note: string) => void
  onJournalNote: (note: string) => void
  onImport: (store: AppStore) => void
  onImportError: (message: string | null) => void
}

type FieldSegment = 'log' | 'rocks' | 'hardness'

const ROCK_PATTERNS: Record<string, string> = {
  Limestone: 'pattern-limestone',
  Dolomite: 'pattern-dolomite',
  Flysch: 'pattern-flysch',
  Karst: 'pattern-karst',
  'Igneous/Metamorphic': 'pattern-igneous',
}

const MOHS_MARKS = [
  { after: 'mohs-2', label: 'Fingernail 2.5' },
  { after: 'mohs-3', label: 'Copper coin 3.5' },
  { after: 'mohs-5', label: 'Steel knife and glass 5.5' },
]

function preview(note: string, fallback: string) {
  const value = note.trim()
  return value || fallback
}

export function JournalBoard({
  store,
  countryOptions,
  guideQuery,
  importError,
  onGuideQuery,
  onOpenCountry,
  onOpenHike,
  onCountryNote,
  onHikeNote,
  onJournalNote,
  onImport,
  onImportError,
}: JournalBoardProps) {
  const [segment, setSegment] = useState<FieldSegment>('log')
  const [openCountry, setOpenCountry] = useState<string | null>(null)
  const [openHike, setOpenHike] = useState<string | null>(null)
  const [tripOpen, setTripOpen] = useState(false)
  const sheets = countrySheets(store, countryOptions)
  const visited = sheets.filter((sheet) => sheet.mark === 'visited')
  const wishlist = sheets.filter((sheet) => sheet.mark === 'wishlist')
  const completed = Object.values(store.hikes).filter((hike) => hike.mark === 'completed')
  const peakWishlist = Object.values(store.hikes).filter((hike) => hike.mark === 'wishlist')
  const highest = completed.reduce<number | null>((best, hike) => {
    if (hike.elevation == null) return best
    return best == null ? hike.elevation : Math.max(best, hike.elevation)
  }, null)

  const filteredGuide = useMemo(() => {
    const q = guideQuery.trim().toLowerCase()
    return FIELD_GUIDE.filter((entry) => {
      if (segment === 'hardness' && entry.group !== 'mohs') return false
      if (segment === 'rocks' && entry.group === 'mohs') return false
      if (!q) return true
      return entry.title.toLowerCase().includes(q) || entry.body.toLowerCase().includes(q) || entry.keywords.some((word) => word.includes(q))
    })
  }, [guideQuery, segment])

  const lithology = ['Limestone', 'Dolomite', 'Flysch', 'Karst', 'Igneous/Metamorphic'] as const
  const rockCounts = Object.fromEntries(lithology.map((rock) => [
    rock,
    completed.filter((hike) => hike.rock === rock).length,
  ])) as Record<(typeof lithology)[number], number>

  const mohs = filteredGuide.filter((entry) => entry.group === 'mohs' && entry.id.startsWith('mohs-'))

  return (
    <section className="journal">
      <header className="journal-hero">
        <h2>Field</h2>
      </header>

      <div className="segmented field-segments" role="tablist" aria-label="Field sections">
        {([
          ['log', 'Log'],
          ['rocks', 'Rocks'],
          ['hardness', 'Hardness'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            className="chip"
            type="button"
            role="tab"
            aria-selected={segment === id}
            aria-pressed={segment === id}
            onClick={() => setSegment(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {segment === 'log' && (
        <>
          <div className="journal-counts">
            <div><b>{completed.length}</b><span>Peaks</span></div>
            <div><b>{visited.length}</b><span>Countries</span></div>
            <div><b>{highest != null ? `${highest} m` : '—'}</b><span>Highest</span></div>
          </div>

          <section className="journal-block">
            <h3>Completed peaks</h3>
            {completed.length === 0 ? (
              <div className="ios-group"><p className="empty-copy">Peaks you complete appear here.</p></div>
            ) : (
              <div className="ios-group">
                {completed.map((hike) => (
                  <div className="ios-row-wrap" key={hike.placeId}>
                    <button className="ios-row" type="button" onClick={() => setOpenHike((current) => current === hike.placeId ? null : hike.placeId)}>
                      <span>
                        <strong>{hike.name}</strong>
                        <em>{preview(hike.note, hike.countryCode)}</em>
                      </span>
                      <b>{hike.elevation != null ? `${hike.elevation} m` : '—'}</b>
                    </button>
                    {openHike === hike.placeId && (
                      <div className="ios-editor">
                        <textarea
                          className="note-field"
                          value={hike.note}
                          placeholder="Field notes"
                          aria-label={`Notes for ${hike.name}`}
                          onChange={(event) => onHikeNote(hike.placeId, event.target.value)}
                        />
                        <button className="ghost-btn" type="button" onClick={() => onOpenHike(hike)}>Show on globe</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="journal-block">
            <h3>Peak wishlist</h3>
            {peakWishlist.length === 0 ? (
              <div className="ios-group"><p className="empty-copy">Peaks you save for later appear here.</p></div>
            ) : (
              <div className="ios-group">
                {peakWishlist.map((hike) => (
                  <div className="ios-row-wrap" key={hike.placeId}>
                    <button className="ios-row" type="button" onClick={() => setOpenHike((current) => current === hike.placeId ? null : hike.placeId)}>
                      <span>
                        <strong>{hike.name}</strong>
                        <em>{preview(hike.note, 'Wishlist')}</em>
                      </span>
                      <b>{hike.elevation != null ? `${hike.elevation} m` : '—'}</b>
                    </button>
                    {openHike === hike.placeId && (
                      <div className="ios-editor">
                        <textarea
                          className="note-field"
                          value={hike.note}
                          placeholder="Field notes"
                          aria-label={`Notes for ${hike.name}`}
                          onChange={(event) => onHikeNote(hike.placeId, event.target.value)}
                        />
                        <button className="ghost-btn" type="button" onClick={() => onOpenHike(hike)}>Show on globe</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="journal-block">
            <h3>Visited countries</h3>
            {visited.length === 0 ? (
              <div className="ios-group"><p className="empty-copy">Mark a country as visited from the globe.</p></div>
            ) : (
              <div className="ios-group">
                {visited.map((sheet) => (
                  <div className="ios-row-wrap" key={sheet.code}>
                    <button className="ios-row" type="button" onClick={() => setOpenCountry((current) => current === sheet.code ? null : sheet.code)}>
                      <span>
                        <strong>{sheet.name}</strong>
                        <em>{preview(store.countryNotes[sheet.code] ?? '', 'Visited')}</em>
                      </span>
                    </button>
                    {openCountry === sheet.code && (
                      <div className="ios-editor">
                        <textarea
                          className="note-field"
                          value={store.countryNotes[sheet.code] ?? ''}
                          placeholder={`Notes on ${sheet.name}`}
                          aria-label={`Notes for ${sheet.name}`}
                          onChange={(event) => onCountryNote(sheet.code, event.target.value)}
                        />
                        <button className="ghost-btn" type="button" onClick={() => onOpenCountry(sheet.code)}>Show on globe</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="journal-block">
            <h3>Wishlist countries</h3>
            {wishlist.length === 0 ? (
              <div className="ios-group"><p className="empty-copy">Countries you hope to visit appear here.</p></div>
            ) : (
              <div className="ios-group">
                {wishlist.map((sheet) => (
                  <div className="ios-row-wrap" key={sheet.code}>
                    <button className="ios-row" type="button" onClick={() => setOpenCountry((current) => current === sheet.code ? null : sheet.code)}>
                      <span>
                        <strong>{sheet.name}</strong>
                        <em>{preview(store.countryNotes[sheet.code] ?? '', 'Wishlist')}</em>
                      </span>
                    </button>
                    {openCountry === sheet.code && (
                      <div className="ios-editor">
                        <textarea
                          className="note-field"
                          value={store.countryNotes[sheet.code] ?? ''}
                          placeholder={`Notes on ${sheet.name}`}
                          aria-label={`Notes for ${sheet.name}`}
                          onChange={(event) => onCountryNote(sheet.code, event.target.value)}
                        />
                        <button className="ghost-btn" type="button" onClick={() => onOpenCountry(sheet.code)}>Show on globe</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="journal-block">
            <h3>Trip note</h3>
            <div className="ios-group">
              <button className="ios-row" type="button" onClick={() => setTripOpen((value) => !value)}>
                <span>
                  <strong>Whole trip</strong>
                  <em>{preview(store.journalNote, 'Add a note for the trip')}</em>
                </span>
              </button>
              {tripOpen && (
                <div className="ios-editor">
                  <textarea
                    className="note-field journal-note"
                    value={store.journalNote}
                    placeholder="A note for the whole trip"
                    aria-label="Trip note"
                    onChange={(event) => onJournalNote(event.target.value)}
                  />
                </div>
              )}
            </div>
          </section>

          <section className="journal-block">
            <h3>Backup</h3>
            <div className="ios-group">
              <button className="ios-row" type="button" onClick={() => exportStore(store)}>
                <span><strong>Export backup</strong></span>
              </button>
              <label className="ios-row file-row">
                <span><strong>Import backup</strong></span>
                <input
                  type="file"
                  accept="application/json"
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (!file) return
                    void importStoreFile(file)
                      .then((next) => {
                        onImport(next)
                        onImportError(null)
                      })
                      .catch(() => onImportError('That file could not be imported. Export a GeoPot backup and try again.'))
                  }}
                />
              </label>
            </div>
            {importError && <p className="status">{importError}</p>}
            <p className="faint">Place data © OpenStreetMap contributors. Mountain fallback © Wikidata.</p>
          </section>
        </>
      )}

      {segment !== 'log' && (
        <>
          {segment === 'rocks' && (
            <section className="journal-block">
              <h3>Collection</h3>
              <div className="specimen-row">
                {lithology.map((rock) => (
                  <article className={`specimen${rockCounts[rock] ? ' is-filled' : ''}`} key={rock}>
                    <span className={`specimen-swatch ${ROCK_PATTERNS[rock]}`} aria-hidden="true" />
                    <strong>{rock}</strong>
                    {rockCounts[rock] > 0 && <b>{rockCounts[rock]}</b>}
                  </article>
                ))}
              </div>
            </section>
          )}
          <div className="search-field">
            <SearchIcon />
            <input
              className="search"
              value={guideQuery}
              onChange={(event) => onGuideQuery(event.target.value)}
              placeholder={segment === 'hardness' ? 'Search hardness' : 'Search rocks and karst'}
              aria-label="Search field reference"
            />
          </div>
          {segment === 'hardness' ? (
            <section className="journal-block">
              <h3>Mohs ladder</h3>
              <div className="ios-group mohs-ladder">
                {mohs.map((entry) => {
                  const mark = MOHS_MARKS.find((item) => item.after === entry.id)
                  return (
                    <div key={entry.id}>
                      <details className="ios-disclosure" id={`guide-${entry.id}`}>
                        <summary>
                          <span className="mohs-num">{entry.title.split('·')[0].trim()}</span>
                          <span>{entry.title.split('·')[1]?.trim() ?? entry.title}</span>
                        </summary>
                        <p className="muted">{entry.body}</p>
                      </details>
                      {mark && <p className="mohs-mark">{mark.label}</p>}
                    </div>
                  )
                })}
              </div>
            </section>
          ) : (
            <>
              {(['rocks', 'karst'] as const).map((group) => {
                const entries = filteredGuide.filter((entry) => entry.group === group)
                if (!entries.length) return null
                return (
                  <section className="journal-block" key={group}>
                    <h3>{group === 'rocks' ? 'Rock types' : 'Karst and landforms'}</h3>
                    <div className="ios-group">
                      {entries.map((entry) => (
                        <details className="ios-disclosure" key={entry.id} id={`guide-${entry.id}`}>
                          <summary>{entry.title}</summary>
                          <p className="muted">{entry.body}</p>
                        </details>
                      ))}
                    </div>
                  </section>
                )
              })}
            </>
          )}
          {filteredGuide.length === 0 && <p className="muted">No reference entries match that search.</p>}
        </>
      )}
    </section>
  )
}
