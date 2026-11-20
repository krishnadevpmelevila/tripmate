import { LogoMark } from '@/components/Logo';

const FEATURES = [
  {
    title: 'Daily Commute',
    body: 'Tell us your route and timings once. TripMate finds people who travel the same way on the same days and suggests regular arrangements.',
  },
  {
    title: 'ReturnRide',
    body: 'Plan the morning and the evening together. Each direction is matched and confirmed on its own, so you always know what is settled.',
  },
  {
    title: 'BackupMatch',
    body: 'If your driver cancels, we look for other rides on your route and show you the options. Nothing changes until you choose.',
  },
  {
    title: 'Commute groups',
    body: 'Form a crew with colleagues or classmates, share a weekly driving schedule and coordinate in one place.',
  },
];

const STEPS = [
  {
    n: '1',
    title: 'Verify your number',
    body: 'Sign in with your phone. Drivers also verify identity, licence and vehicle documents.',
  },
  {
    n: '2',
    title: 'Set your commute',
    body: 'Save home and office, add your usual times, and choose car, bike or either.',
  },
  {
    n: '3',
    title: 'Match and ride',
    body: 'Pick from ranked matches with clear reasons, request a seat, and track the ride.',
  },
];

const FAQ = [
  {
    q: 'Is TripMate a taxi service?',
    a: 'No. TripMate connects people who are already making the same journey. Drivers travel their own route; passengers share the running costs.',
  },
  {
    q: 'How much does a ride cost?',
    a: 'Drivers can propose a contribution towards fuel and running costs, capped per kilometre for each city. You see the amount and how it is calculated before you request a seat. Cost sharing is enabled only once it has been cleared for each city.',
  },
  {
    q: 'Who can drive on TripMate?',
    a: 'Only members whose identity, driving licence, registration, insurance and pollution certificate have been reviewed and approved.',
  },
  {
    q: 'What happens to my location?',
    a: 'Your location is used only with your permission and is shared live only with the people on an active trip. Other members never see your home address — only the area you travel from.',
  },
  {
    q: 'Where is TripMate available?',
    a: 'We are starting in Kochi, with a pilot for IT parks and colleges along the Aluva–Kakkanad corridor. More cities will follow.',
  },
];

export default function Home() {
  return (
    <>
      <header className="border-line sticky top-0 z-10 border-b bg-[var(--tm-color-background)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <a href="#top" className="flex items-center gap-2.5" aria-label="TripMate home">
            <LogoMark />
            <span className="text-lg font-bold tracking-tight">TripMate</span>
          </a>
          <nav
            aria-label="Sections"
            className="text-ink-2 hidden gap-7 text-sm font-medium sm:flex"
          >
            <a href="#features" className="hover:text-ink">
              Features
            </a>
            <a href="#how" className="hover:text-ink">
              How it works
            </a>
            <a href="#safety" className="hover:text-ink">
              Safety
            </a>
            <a href="#faq" className="hover:text-ink">
              FAQ
            </a>
          </nav>
        </div>
      </header>

      <main id="top">
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 md:grid-cols-[1.1fr_1fr] md:py-24">
          <div className="space-y-6">
            <span className="bg-accent-subtle text-accent-ink inline-flex rounded-full px-3 py-1 text-xs font-semibold">
              Launching in Kochi
            </span>
            <h1 className="text-4xl leading-[1.08] font-bold tracking-tight sm:text-5xl md:text-6xl">
              Share the ride.
              <br />
              Make the journey better.
            </h1>
            <p className="text-ink-2 max-w-xl text-lg leading-relaxed">
              TripMate connects verified commuters travelling the same way, so you can share a car
              or bike, split running costs and get to work or college — every day, both ways.
            </p>
            <p className="text-ink-2 text-sm">
              The Android and iOS apps are in development. Store links will appear here at launch.
            </p>
          </div>
          <RouteIllustration />
        </section>

        <section id="features" className="bg-muted scroll-mt-16 py-20">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="max-w-2xl text-3xl font-bold tracking-tight">
              Built for the commute you make every day
            </h2>
            <div className="mt-10 grid gap-4 sm:grid-cols-2">
              {FEATURES.map((f) => (
                <article key={f.title} className="border-line bg-surface rounded-card border p-6">
                  <h3 className="text-lg font-semibold">{f.title}</h3>
                  <p className="text-ink-2 mt-2 leading-relaxed">{f.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="how" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-20">
          <h2 className="text-3xl font-bold tracking-tight">How it works</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="space-y-3">
                <span className="bg-primary text-on-primary grid size-9 place-items-center rounded-full text-sm font-bold">
                  {s.n}
                </span>
                <h3 className="text-lg font-semibold">{s.title}</h3>
                <p className="text-ink-2 leading-relaxed">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="safety" className="bg-primary text-on-primary scroll-mt-16 py-20">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 md:grid-cols-2">
            <div className="space-y-4">
              <h2 className="text-3xl font-bold tracking-tight">Safety is part of every trip</h2>
              <p className="leading-relaxed opacity-80">
                Every driver and vehicle is reviewed before offering rides. Every trip is rated by
                both sides, and reliability is visible to everyone.
              </p>
            </div>
            <ul className="space-y-4">
              {[
                'Phone, identity, licence and vehicle verification',
                'Live trip sharing with people you trust',
                'Emergency screen with one-tap access to 112 and your contacts',
                'Report and block any member; reviewed by our safety team',
                'Exact home addresses are never shown to other members',
              ].map((item) => (
                <li key={item} className="flex gap-3">
                  <span
                    className="bg-accent mt-2 size-2 shrink-0 rounded-full"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="faq" className="mx-auto max-w-3xl scroll-mt-16 px-4 py-20">
          <h2 className="text-3xl font-bold tracking-tight">Questions</h2>
          <div className="divide-line border-line mt-8 divide-y border-y">
            {FAQ.map((f) => (
              <details key={f.q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                  {f.q}
                  <span
                    className="text-ink-3 text-xl transition-transform group-open:rotate-45"
                    aria-hidden="true"
                  >
                    +
                  </span>
                </summary>
                <p className="text-ink-2 mt-3 leading-relaxed">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-line border-t">
        <div className="text-ink-2 mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm sm:flex-row sm:justify-between">
          <span className="flex items-center gap-2">
            <LogoMark size={20} /> TripMate · Kochi, Kerala
          </span>
          <span>© 2026 TripMate</span>
        </div>
      </footer>
    </>
  );
}

/** Stylised corridor map: two commuters' routes converging into one shared ride. */
function RouteIllustration() {
  return (
    <div className="bg-muted border-line overflow-hidden rounded-[20px] border" aria-hidden="true">
      <svg viewBox="0 0 480 400" className="h-auto w-full">
        <rect width="480" height="400" fill="#EEF1EC" />
        <path d="M-10 60 C 60 90, 40 170, 100 220 S 80 340, 30 400" fill="#D6E3DC" />
        <g stroke="#fff" strokeLinecap="round" fill="none">
          <path d="M150 -10 C 180 100, 200 170, 260 240 S 350 330, 400 410" strokeWidth="12" />
          <path d="M-10 250 C 120 230, 260 250, 490 210" strokeWidth="10" />
          <path d="M300 -10 L 330 410" strokeWidth="6" />
          <path d="M-10 130 L 490 110" strokeWidth="6" />
        </g>
        <path
          d="M120 40 C 150 70, 165 95, 190 120"
          stroke="#9AA59F"
          strokeWidth="4"
          strokeDasharray="1 9"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M190 120 C 210 175, 230 205, 265 245 S 340 320, 372 352"
          stroke="#20352A"
          strokeWidth="7"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M255 150 L 222 186"
          stroke="#9AA59F"
          strokeWidth="4"
          strokeDasharray="1 9"
          strokeLinecap="round"
        />
        <circle cx="120" cy="40" r="8" fill="#fff" stroke="#20352A" strokeWidth="3" />
        <circle cx="255" cy="150" r="8" fill="#fff" stroke="#20352A" strokeWidth="3" />
        <circle cx="190" cy="120" r="11" fill="#A7D94B" stroke="#fff" strokeWidth="4" />
        <circle cx="222" cy="186" r="11" fill="#A7D94B" stroke="#fff" strokeWidth="4" />
        <circle cx="372" cy="352" r="12" fill="#20352A" stroke="#fff" strokeWidth="4" />
        <g fontFamily="Inter, sans-serif" fontSize="13" fontWeight="600" fill="#17221D">
          <rect x="132" y="88" width="64" height="26" rx="13" fill="#fff" />
          <text x="146" y="106">
            8:05
          </text>
          <rect x="300" y="300" width="96" height="26" rx="13" fill="#fff" />
          <text x="312" y="318">
            Infopark
          </text>
        </g>
      </svg>
    </div>
  );
}
