import { Outlet, useLocation, useMatch } from 'react-router-dom'
import Sidebar from './Sidebar'
import TopBar from './TopBar'

export default function AppLayout() {
  const { pathname, search } = useLocation()
  const staffRoom = useMatch('/chaty/stanice/:sid/:customer')
  const stationInbox = staffRoom || (pathname === '/chaty' && new URLSearchParams(search).has('stanice'))
  const jeDetail = pathname !== '/chaty' && pathname !== '/denik' && pathname !== '/encyklopedie' && pathname !== '/'

  return (
    <div className={`flex h-dvh flex-col bg-cream text-night ${stationInbox ? 'ornio-admin' : ''}`}>
      <TopBar />
      <div className="isolate flex min-h-0 flex-1">
        <aside
          className={`w-full shrink-0 flex-col border-r border-line bg-sand md:flex md:w-80 ${
            jeDetail ? 'hidden' : 'flex'
          }`}
        >
          <Sidebar />
        </aside>

        <div
          className={`ornio-terrain relative isolate min-w-0 flex-1 overflow-hidden md:block ${
            jeDetail ? 'block' : 'hidden'
          }`}
        >
          <ContourLines />
          <main className="h-full overflow-y-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  )
}

export function ContourLines() {
  return (
    <svg
      aria-hidden="true"
      className="ornio-contours pointer-events-none absolute inset-0 -z-10 size-full"
      fill="none"
      stroke="currentColor"
    >
      <defs>
        <g id="ornio-hill">
          {Array.from({ length: 16 }, (_, i) => (
            <path
              key={i}
              transform={`scale(${1 - i * 0.058})`}
              vectorEffect="non-scaling-stroke"
              strokeWidth={i % 5 === 0 ? 1.4 : 0.85}
              d="M-570 -10 C-550 90 -425 42 -372 110 S-350 240 -235 222 S-160 340 -92 372 Q-34 400 12 383"
            />
          ))}
        </g>
      </defs>
      <use href="#ornio-hill" x="100%" />
      <g transform="rotate(180)">
        <use href="#ornio-hill" y="-100%" />
      </g>
    </svg>
  )
}
