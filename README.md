# SportlyTM – Meciuri & Terenuri Timișoara

![React](https://img.shields.io/badge/React-18.3-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet-OpenStreetMap-199900?style=flat-square&logo=leaflet&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5.4-646CFF?style=flat-square&logo=vite&logoColor=white)

**SportlyTM** (*Meciuri & Terenuri Timișoara*) is a modern, mobile-first and desktop web application built for the amateur sports community in **Timișoara, Romania**. Inspired by platforms like Playtomic, Strava, and Airbnb, it helps local players find teammates for pickup games (5v5 synthetic football, 3x3 streetball, padel, tennis, running), automatically split court rental costs, connect via rich social profiles, and explore both free public park courts and private sports venues across Timișoara on an interactive map.

---

## Key Features

- **Open Matches Lobby (*Feed Meciuri Deschise & Meciuri Trecute*):**
  - Filter pickup games across **8 sports & activities** (*Fotbal Sintetic*, *Baschet*, *Padel*, *Tenis*, *Ping Pong*, *Alergat*, *Bicicletă*, *Volei & Fitness*), skill level (*Relaxat / Începător*, *Intermediar*, *Competitiv*), cost (*Gratis* vs. *Cu plată*), or live text search.
  - Auto-hides expired matches from the active lobby while archiving them in the **Meciuri trecute** tab, with **1-tap Reorganize Match** (automatically pre-filling the same weekday next week).
  - **Post-Match Final Score & Fair-Play Kudos:** Participants can record the final match score and award **Fair-Play** votes (`match_kudos`) displayed on player profiles.
  - **Automatic Cost Split & Revolut Integration:** Dynamically computes and updates the per-player court fee as players join or leave, generates direct `revolut.me/@tag` payment links, copies exact per-player RON amounts, and lets participants mark **„Am achitat ✓”** live on the match roster.
  - **Interactive Sport Equipment Checklist:** Organizers and players can list needed gear (*Minge fotbal*, *Set veste*, *Mingi padel*, *Palete rezervă*, etc.) and claim items in real time (**„Aduc eu ✓”**).
  - **Live Match Lobby Chat, Direct Invites & Host Controls:** Built-in per-match chat with quick-reply presets, direct **Invite to Match** notifications, organizer edit/cancel match controls, and one-tap **WhatsApp / Deep-Link (`?match=...`)** invite sharing.
  - **Near-Me Distance Sorting (*Lângă mine*):** Detects browser GPS to display real distances (`m` / `km`) and sort matches and courts nearest-first.
- **1-Click Court Booking Request (*Request-to-Book – Etapa 1*):**
  - Organizers and players can generate a booking request (`public.bookings` + isolated `private.booking_secrets`) for Timișoara sports bases with a unique **magic link `/confirm/<token>`** requiring **no account or password** for the venue manager.
  - Venue managers open `/confirm/<token>` on mobile to view the requested slot, sport, group size, and organizer phone (`tel:`), and tap **Confirmă rezervarea** or **Ocupat / Propune altă oră** (+ optional note).
  - Once decided or after `start_time`, `/confirm/<token>` locks into **strict read-only mode** enforced at the Postgres RPC level, while match cards update in real time and Web Push notifications alert the organizer and enrolled players.
  - Built-in contact differentiation: **WhatsApp (`wa.me/407...`)** for mobile numbers vs. **`tel:` direct call + link copy** for landline numbers (`0256...`).
- **Interactive Timișoara Court Map & Directory (*Harta Terenurilor*):**
  - Pre-loaded with **220+ satellite-verified sports locations across Timișoara** (combining flagship sports bases, 10 pilot booking venues, padel/tennis clubs, parks, and cycling trails with real OpenStreetMap court polygons) plus live **Overpass API** sync (*Reîncarcă din hartă*).
  - **Esri World Imagery Hybrid Satellite Map & Smart Clustering:** Groups dense city-wide pins into zone clusters at low zoom (`zoom < 14`), highlights courts hosting active open matches, and lets users drop a pin to add new community courts (`custom_venues`).
  - **Community-Confirmed Court Status (*Status teren comunitate*):** Players can verify and publish live field reports on any Timișoara court (`venue_reports`) synced across all users.
- **Create a Match (*Creează un Meci*):**
  - Sport-filtered venue selector with interactive map picker, custom venue pin placement, quick title suggestions, date/time pickers, player capacity steppers, and live per-person cost preview.
- **Players Directory & Rich Profiles (*Jucători & Profilul Meu*):**
  - Dedicated **Jucători** directory (`PlayersView.tsx`), shareable `?player=<id>` profile links, real profile photo upload with client-side resize (`avatarUpload.ts` + Supabase Storage bucket `avatars`), Fair-Play badges, and direct match invites.
- **Installable PWA, Real-Time Cloud Sync, Web Push & Dark Mode:**
  - Installable **PWA** (`manifest.webmanifest`, `sw.js`, iOS/Android install banner) with **Light / Dark Mode** and route-level code-splitting (`React.lazy`).
  - **Supabase Cloud** (`@supabase/supabase-js` + PostgreSQL RLS + Realtime + `push-notify` Edge Function + `pg_cron` automated pre-match reminders ~90 min before kickoff), plus offline/local fallback.

---

## Tech Stack

- **Frontend Framework:** React 18 + TypeScript (Strict Mode)
- **Build Tool:** Vite 5
- **Styling:** Tailwind CSS 3.4 (`Plus Jakarta Sans` typography, custom *Happy Sporty Green* palette)
- **Interactive Mapping:** Leaflet 1.9 + OpenStreetMap tiles + custom SVG `L.divIcon` markers
- **Icons & Avatars:** `lucide-react` + deterministic, zero-broken-asset initial avatars

---

## Folder Structure

```text
sportlytm/
├── index.html                    # Entry HTML (Romanian metadata & inline SVG favicon)
├── package.json                  # Scripts and dependencies
├── tailwind.config.js            # Custom Happy Sporty Green theme tokens
├── tsconfig.json                 # Strict TypeScript configuration
├── vite.config.ts                # Vite bundler config
└── src/
    ├── App.tsx                   # Responsive app shell & modal orchestration
    ├── main.tsx                  # React root & Leaflet CSS entry
    ├── index.css                 # Tailwind layers & Leaflet z-index containment
    ├── components/
    │   ├── Avatar.tsx            # Colorful initial-based player avatars
    │   ├── CreateMatchView.tsx   # Validated match creation form & live cost preview
    │   ├── FeedView.tsx          # Open matches lobby, hero stats & filters
    │   ├── MapView.tsx           # Map/List directory & mobile bottom sheet
    │   ├── MatchCard.tsx         # Match card with live cost split & join toggle
    │   ├── MatchDetailsModal.tsx # Full match details, rules & clickable roster
    │   ├── Navbar.tsx            # Desktop top header & mobile 4-tab bottom bar
    │   ├── PlayerProfileModal.tsx# Public player social bio & skill modal
    │   ├── ProfileView.tsx       # Current user profile editor & demo reset
    │   ├── TimisoaraMap.tsx      # Leaflet map wrapper with custom SVG divIcons
    │   └── ToastContainer.tsx    # Non-intrusive feedback toasts
    ├── context/
    │   └── SportlyContext.tsx    # Single source of truth + localStorage sync
    ├── data/
    │   ├── mockData.ts                 # Pre-populated Timișoara matches & player profiles
    │   └── timisoaraVerifiedVenues.ts  # 215+ satellite-verified Timișoara courts & clubs
    ├── types/
    │   └── index.ts                    # Strict TypeScript interfaces
    └── utils/
        ├── overpassService.ts          # Live OpenStreetMap Overpass sync & deduplication
        └── sportConfig.ts              # Sport icons, pin glyphs, date & RON formatters
```

---

## Getting Started

### Prerequisites

- **Node.js** `>= 18.0.0`
- **npm** `>= 9.0.0`

### Installation & Local Development

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Raul-C-15/sportly-tm.git
   cd sportly-tm
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open the local URL printed in your terminal (typically `http://localhost:5173`) to explore **SportlyTM** in your browser.

4. **Type-check and build for production:**
   ```bash
   npm run build
   ```

5. **Preview the production bundle locally:**
   ```bash
   npm run preview
   ```

---

## Deploying Online (Vercel / Netlify)

SportlyTM includes SPA rewrite rules (`vercel.json` and `public/_redirects`) and code-split vendor chunks out of the box:

1. Import `https://github.com/Raul-C-15/sportly-tm` into **Vercel** (or **Netlify**).
2. Add the two Supabase environment variables in your project settings (matching `.env.example`):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Deploy — Vite automatically builds `dist/` and enables real-time multi-user matches, chat, equipment checklists, Revolut cost splits, and `?match=<id>` WhatsApp share links.

---

## License

This project is open-source and available for portfolio and educational purposes.
