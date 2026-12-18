import {AustralSections} from './AustralSections'
import {useEffect, useRef, useState} from 'react'
import type {CSSProperties, Dispatch, SetStateAction} from 'react'
import {Link, useSearchParams, useNavigate, useParams} from 'react-router-dom'
import {available, episodes, media} from './content'
import type {Episode, Page} from './content'
import type {Mode, Progress} from './progress'
import {Artwork} from './artwork'

type Props = {progress: Progress; update: Dispatch<SetStateAction<Progress>>}
export function Reader(props: Props) {
  const {id} = useParams()
  const episode = episodes.find(item => item.id === id)
  if (!episode || !available(episode)) return <section className="layout"><h1>Episodio no disponible</h1><Link to="/biblioteca">Volver a biblioteca</Link></section>
  return <Chapter key={episode.id} episode={episode} {...props}/>
}
function ReadingPage({page, eager}: {page: Page; eager: boolean}) {
  if (page.endCard) return <figure className="page script-page season-end">
    <figcaption className="season-end-copy">
      <strong>AUSTRAL</strong>
      <span>{page.endCard}</span>
    </figcaption>
  </figure>
  const illustratedSequence = Boolean(page.image && page.panels.some(panel => panel.description))
  const overlay = Boolean(page.image) && !illustratedSequence
  return <figure className={overlay ? "page" : "page script-page"}>
    {page.image ? <Artwork art={page.image} alt={page.alt} eager={eager}/> : <figcaption className="script-heading"><small>Ilustración pendiente</small></figcaption>}
    {page.panels.map(panel => {
      const spoken = panel.lines.filter(line => line.kind === 'dialogue' || line.kind === 'broadcast')
      if (!spoken.length) return null
      return <div key={panel.id} className={overlay ? 'panel overlay' : 'panel'} style={overlay ? {left: panel.x + '%', top: panel.y + '%', width: panel.width + '%', minHeight: panel.height + '%'} : undefined}>
        {spoken.map((line, i) => {
          const x = line.speakerX
          const position = x == null ? undefined : {'--speaker-x': x + 'cqi'} as CSSProperties
          return <p key={i} className={line.kind} data-voice={x === null ? 'offscreen' : x === undefined ? undefined : 'visible'} style={position}>
            {line.speaker && <strong>{line.speaker}</strong>}{line.text}
          </p>
        })}
      </div>
    })}
  </figure>
}
function magazinePages(pages: Page[]) {
  const spreads: number[][] = []
  pages.forEach((page, index) => {
    const previous = spreads.at(-1)
    if (!previous || page.startsSpread || previous.length === 2) spreads.push([index])
    else previous.push(index)
  })
  return spreads
}

function Chapter({episode, progress, update}: Props & {episode: Episode}) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [index, setIndex] = useState(() => params.get('continuar') === '1' ? Math.max(0, episode.pages.findIndex(page => page.id === progress.positions[episode.id])) : 0)
  const [zoom, setZoom] = useState(1)
  const [notice, setNotice] = useState('')
  const reader = useRef<HTMLElement>(null)
  const stream = useRef<HTMLDivElement>(null)
  const currentIndex = useRef(index)
  currentIndex.current = index
  const touch = useRef<{x: number; y: number} | null>(null)
  const vertical = progress.mode === 'vertical'
  const magazine = progress.mode === 'revista'
  const groups = magazine ? magazinePages(episode.pages) : episode.pages.map((_, i) => [i])
  const groupIndex = groups.findIndex(group => group.includes(index))
  const last = groups.length - 1
  const visible = groups[groupIndex]
  const page = episode.pages[index]
  const nextEpisode = episodes.find(item => item.season === episode.season && item.number === episode.number + 1 && available(item))
  useEffect(() => {
    update(previous => {
      if (previous.last?.episode === episode.id && previous.last.page === page.id) return previous
      return {...previous, last: {episode: episode.id, page: page.id}, positions: {...previous.positions, [episode.id]: page.id}}
    })
    for (const next of episode.pages.slice(index + 1, index + 3)) {
      if (!next.image) continue
      const image = new Image()
      image.src = media(next.image.webp ?? next.image.jpeg!)
    }
  }, [episode, index, page.id, update])

  useEffect(() => {
    if (!vertical || !stream.current) return
    const root = stream.current
    const pages = [...root.querySelectorAll<HTMLElement>('[data-page]')]
    const target = pages[currentIndex.current]
    root.scrollTop = target.offsetTop
    const observePage = () => {
      const marker = root.scrollTop + Math.min(root.clientHeight * 0.35, 160)
      let active = 0
      for (const [i, el] of pages.entries()) if (el.offsetTop <= marker) active = i
      if (root.scrollTop > 0 && root.scrollHeight - root.clientHeight - root.scrollTop < 2) active = pages.length - 1
      setIndex(active)
    }
    root.addEventListener('scroll', observePage, {passive: true})
    return () => root.removeEventListener('scroll', observePage)
  }, [vertical, episode])
  useEffect(() => {
    if (!vertical) stream.current?.scrollTo(0, 0)
  }, [index, vertical, magazine])
  function move(offset: number) {
    const next = groups[Math.min(last, Math.max(0, groupIndex + offset))][0]
    if (vertical && stream.current) {
      const target = stream.current.querySelector<HTMLElement>('[data-page="' + next + '"]')
      if (target) stream.current.scrollTop = target.offsetTop
    }
    setIndex(next)
  }
  async function fullScreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await reader.current?.requestFullscreen()
    } catch { setNotice('La pantalla completa no está disponible en este dispositivo.') }
  }
  return <section className="reader" ref={reader} tabIndex={0} onKeyDown={event => {
    if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLMediaElement || vertical || event.repeat) return
    if (event.key === 'ArrowLeft') move(-1)
    if (event.key === 'ArrowRight') move(1)
  }}>
    <header className="reader-bar">
      <Link className="return-home" to="/">← Volver al inicio</Link>
      <Link to={'/biblioteca/' + episode.season}>← Biblioteca</Link><label className="episode-picker">
        <span>Elegir episodio</span>
        <select value={episode.id} onChange={event => navigate('/leer/' + event.target.value)}>
          {episodes.filter(item => item.season === episode.season && available(item)).map(item =>
            <option key={item.id} value={item.id}>{item.number}. {item.title ?? 'Episodio ' + item.number}</option>
          )}
        </select>
      </label>
      <div className="controls">
        <select aria-label="Formato de lectura" value={progress.mode} onChange={event => {
          const mode = event.target.value as Mode
          setZoom(1)
          update(old => ({...old, mode}))
        }}>
          <option value="revista">Revista</option>
          <option value="horizontal">Viñeta individual</option>
          <option value="vertical">Vertical</option>
        </select>
        <button disabled={zoom <= 1} onClick={() => setZoom(value => Math.max(1, value - .25))} aria-label="Alejar">−</button>
        <button disabled={zoom >= 2} onClick={() => setZoom(value => Math.min(2, value + .25))} aria-label="Acercar">+</button>
        {document.fullscreenEnabled && <button onClick={fullScreen}>Pantalla completa</button>}
      </div>
      <AustralSections/>
      {episode.soundtrack && <div className="reader-soundtrack">
        <div className="soundtrack-label"><span>Soundtrack</span><strong>{episode.soundtrack.title}</strong></div>
        <audio controls loop preload="none" src={media(episode.soundtrack.file)}
          aria-label={`Soundtrack de ${episode.title ?? 'AUSTRAL'}`} />
      </div>}
      {notice && <small role="status">{notice}</small>}
    </header>
    <div className={'stream ' + (vertical ? 'vertical' : zoom === 1 ? 'horizontal fit-page' : 'horizontal')} ref={stream}
      onTouchStart={event => { touch.current = event.touches.length === 1 ? {x:event.touches[0].clientX,y:event.touches[0].clientY} : null }}
      onTouchCancel={() => { touch.current = null }}
      onTouchMove={event => { if (event.touches.length !== 1) touch.current = null }}
      onTouchEnd={event => {
        const start = touch.current
        touch.current = null
        if (vertical || zoom > 1 || !start || event.touches.length || window.visualViewport && window.visualViewport.scale > 1) return
        const dx = event.changedTouches[0].clientX - start.x
        const dy = event.changedTouches[0].clientY - start.y
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1)
      }}>
      {magazine ? <article className="spread" key={groupIndex} style={{width: zoom * 100 + '%'}}>
        <div className="folio"><span>AUSTRAL &nbsp; / &nbsp; {episode.title}</span><b>{String(groupIndex + 1).padStart(2, '0')}</b></div>
        <div className="spread-art">
          {visible.map(i => <ReadingPage key={episode.pages[i].id} page={episode.pages[i]} eager/>)}
        </div>
      </article> : (vertical ? episode.pages : [page]).map((item,i) => <div className="page-holder" style={{width: (zoom * 100) + '%'}} key={item.id} data-page={vertical ? i : index}><ReadingPage page={item} eager={item.id === page.id}/></div>)}
    </div>
    <footer className="reader-footer">
      <button disabled={!groupIndex} onClick={() => move(-1)}>← Anterior</button>
      <select aria-label={magazine ? 'Ir a página' : 'Ir a escena'} value={groupIndex} onChange={event => move(Number(event.target.value) - groupIndex)}>
        {groups.map(([first], i) => <option key={episode.pages[first].id} value={i}>{magazine ? 'Pág.' : 'Escena'} {i + 1} / {groups.length}</option>)}
      </select>
      {groupIndex === last && nextEpisode
        ? <Link className="outline" to={'/leer/' + nextEpisode.id}>Episodio {nextEpisode.number} →</Link>
        : <button disabled={groupIndex === last} onClick={() => move(1)}>Siguiente →</button>}
      {groupIndex === last && episode.status === 'publicado' && <button disabled={progress.completed.includes(episode.id)} onClick={() => update(old => ({...old, completed: [...old.completed, episode.id]}))}>{progress.completed.includes(episode.id) ? 'Completado' : 'Marcar como leído'}</button>}
    </footer>
  </section>
}

