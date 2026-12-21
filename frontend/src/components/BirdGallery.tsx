import { useEffect, useRef, useState } from 'react'
import { Feather } from 'lucide-react'
import { photos } from '../lib/birdPhotos'

const birds = [
  ['Ledňáček říční', 'Alcedo atthis'],
  ['Červenka obecná', 'Erithacus rubecula'],
  ['Sýkora koňadra', 'Parus major'],
  ['Kos černý', 'Turdus merula'],
].map(([name, latin]) => {
  const [thumbnail, author, license, licenseUrl] = photos[latin]
  const image = '/' + latin.toLowerCase().replaceAll(' ', '-') + '.webp'
  const filename = latin === 'Alcedo atthis'
    ? 'Alcedo_atthis_-England-8.jpg'
    : thumbnail.split('/').at(-2)
  const source = 'https://commons.wikimedia.org/wiki/File:' + filename
  return { name, latin, image, author, license, licenseUrl, source }
})

export default function BirdGallery() {
  const [index, setIndex] = useState(0)
  const progress = useRef<HTMLDivElement>(null)
  const [loaded, setLoaded] = useState<string[]>([])
  const bird = birds[index]

  const ready = loaded.includes(bird.latin)
  const next = birds.findIndex((_, step) =>
    step > 0 && loaded.includes(birds[(index + step) % birds.length].latin))
  const canAdvance = next !== -1
  const step = useRef(1)

  useEffect(() => {
    if (!canAdvance) return
    step.current = next
    if (!ready) {
      const skip = window.setTimeout(() => setIndex(current => (current + next) % birds.length), 300)
      return () => window.clearTimeout(skip)
    }
  }, [next, ready, canAdvance])

  useEffect(() => {
    const bar = progress.current
    if (!bar || !ready || !canAdvance) return
    const animation = bar.animate(
      [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
      { duration: 7000, fill: 'forwards' },
    )
    animation.onfinish = () => setIndex(current => (current + step.current) % birds.length)
    return () => animation.cancel()
  }, [index, ready, canAdvance])

  return (
    <section className="bird-gallery" aria-label="Fotografie ptáků">
      <div className="bird-frame" onPointerLeave={event => event.currentTarget.removeAttribute('data-lens')}
        onPointerMove={event => {
          if (event.pointerType === 'touch') return
          const frame = event.currentTarget
          const bounds = frame.getBoundingClientRect()
          frame.style.setProperty('--x', event.clientX - bounds.left + 'px')
          frame.style.setProperty('--y', event.clientY - bounds.top + 'px')
          frame.setAttribute('data-lens', '')
        }}>
        {!loaded.includes(bird.latin) && <Feather size={70} />}
        {birds.map(item => (
          <div className="bird-slide" key={item.latin}
            aria-hidden={item !== bird} data-active={item === bird && loaded.includes(item.latin)}>
            <img src={item.image} alt={item.name} fetchPriority={item === birds[0] ? 'high' : 'low'}
              onLoad={() => setLoaded(old => old.includes(item.latin) ? old : [...old, item.latin])} />

          </div>
        ))}
        {ready && (
          <div className="bird-lens" aria-hidden="true">
            <img src={bird.image} alt="" />
            <div className="bird-lens-ring" />
          </div>
        )}
        <div className="bird-caption">
          <h2>{bird.name}</h2>
          <i>{bird.latin}</i>
        </div>
      </div>
      <div className="bird-progress" aria-hidden="true">
        {birds.map((item, i) => (
          <div key={item.latin} className="bird-track">
            <div ref={i === index ? progress : null} className="bird-fill"
              style={{ transform: i < index ? 'scaleX(1)' : 'scaleX(0)' }} />
          </div>
        ))}
      </div>
      <p className="bird-credit">
        <a href={bird.source} target="_blank" rel="noreferrer">{bird.author} · Wikimedia Commons</a>
        {' · '}<a href={bird.licenseUrl} target="_blank" rel="noreferrer">{bird.license}</a>
        {' · WebP'}
      </p>
    </section>
  )
}
