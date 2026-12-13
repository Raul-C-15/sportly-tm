# SportlyTM – Plan Rezervări & Monetizare + Specificație Etapa 1

## 1. Context & Viziune
- **Aplicație live:** https://sportly-tm.vercel.app
- **Concept:** Platformă locală în Timișoara de matchmaking sportiv + hartă interactivă a terenurilor, monetizată prin conectarea comunității de jucători direct cu rezervările la bazele sportive partenere (B2B).

---

## 2. Roadmap în 3 Etape (fără plăți online sau integrări grele din prima)

### Etapa 1 – Request-to-Book cu confirmare din 1 click (MVP curent)
1. Jucătorii creează un meci sau deschid o bază parteneră și apasă **„Solicită rezervarea terenului”**.
2. Se înregistrează cererea (`pending`) și se generează un magic link unic: `/confirm/<token>` (fără cont și fără parolă pentru administratorul bazei).
3. Pagina `/confirm/<token>` afișează detaliile meciului (sport, număr jucători, dată/interval orar, nume + telefon organizator) și 2 acțiuni mari: **Confirmă** și **Ocupat / Propune altă oră** (+ notă opțională).
   - Dacă rezervarea este deja `confirmed` / `rejected` / `cancelled` **sau** a trecut `start_time`, pagina `/confirm/<token>` devine strict **read-only** (validat și la nivel de bază de date, fără posibilitate de suprascriere).
4. La confirmare sau respingere, statusul rezervării se actualizează automat în timp real pe cardul meciului, iar organizatorul primește notificare live + Web Push.
5. **Distribuție & Backup WhatsApp / Telefon:**
   - Pentru bazele cu număr mobil (`07xx`): buton **„Trimite pe WhatsApp”** (`wa.me/407...`) cu mesaj precompletat (care include și linkul `/confirm/<token>` dacă a fost creată cererea).
   - Pentru bazele cu număr fix (`0256...`, ex. *Tenis Club As*): UI-ul **nu** afișează `wa.me/`, ci buton **`tel:` („Sună la bază”)** + copiere link confirmare.

### Etapa 2 – Calendar live & mini-admin (după 2–3 baze active)
- Rol `venue_admin` cu vedere simplă pe telefon (grile orare zilnice pe terenuri individuale `courts`).
- Blocare manuală în 3 secunde pentru rezervările venite la telefon / abonamente recurente săptămânale.
- Constrângere la nivel de bază de date (`EXCLUDE USING gist` / tranzacție atomică) pentru a împiedica double-booking (`confirmed` suprapus pe același `court_id`).
- Opțiune „Deschide meciul pentru X jucători” legată direct de feed-ul public.

### Etapa 3 – Plată avans / cotă-parte per jucător (ulterior)
- Doar după ce există trafic recurent și formă juridică (PFA/SRL), pentru reducerea neprezentărilor și monetizare prin comision / abonament.

---

## 3. Arhitectură Tehnică Etapa 1

### 3.1 Legătura cu `timisoaraVerifiedVenues.ts` (fără tabel `courts` în Etapa 1)
- În Etapa 1 **nu** introducem tabelul `courts` și nu duplicăm cele 215+ terenuri în Postgres: fiecare intrare din `src/data/timisoaraVerifiedVenues.ts` reprezintă deja o unitate sportivă distinctă cu un `id` stabil de tip `text` (ex. `'venue-davia-sport'`, `'venue-helios-sport'`), exact cum funcționează deja `public.matches.venue_id` și `public.venue_reports.venue_id`.
- `public.bookings` stochează `venue_id text not null` + snapshot-ul `venue_name` și `venue_address`, astfel încât pagina `/confirm/<token>` să funcționeze dintr-un singur apel RPC rapid, fără a încărca bundle-ul complet de terenuri.
- `organizer_phone` este păstrat **exclusiv pe cererea de rezervare** (în tabelul privat `private.booking_secrets`), fără a modifica `public.profiles` în Etapa 1.

### 3.2 Securitate Date & Separare Secretelor (`public.bookings` + `private.booking_secrets`)
Pentru ca statusul rezervării (`pending` / `confirmed` / `rejected` / `cancelled`) să fie vizibil live pe cardul meciului prin Supabase Realtime, **fără a expune vreodată public `organizer_phone` sau `confirm_token`**:
- **`public.bookings`** conține doar metadatele non-sensibile (`id`, `venue_id`, `venue_name`, `venue_address`, `match_id`, `organizer_id`, `sport`, `players_count`, `start_time`, `end_time`, `status`, `source`, `proposed_note`, `responded_at`, `created_at`). Are `SELECT` permis prin RLS, dar **fără `INSERT/UPDATE/DELETE` direct din client** (nicio persoană nu poate falsifica `status = 'confirmed'` din consolă).
- **`private.booking_secrets`** (în schema `private`, neexpusă în Data API sau Realtime) stochează `booking_id`, `organizer_phone` și `confirm_token` (unic, 192 biți entropie).
- Toate mutațiile și citirile cu token trec prin RPC-uri `SECURITY DEFINER` cu `SET search_path = ''`:
  1. `public.create_booking_request(...)` (`authenticated`) — creează cererea + tokenul și le returnează organizatorului.
  2. `public.get_organizer_booking_secret(p_booking_id)` (`authenticated`) — returnează `organizer_phone` și `confirm_token` **doar** dacă `auth.uid()::text = organizer_id`.
  3. `public.get_booking_by_token(p_token)` (`anon, authenticated`) — returnează detaliile rezervării + `organizer_phone` + `is_readonly` doar posesorului tokenului valid.
  4. `public.respond_booking_by_token(p_token, p_decision, p_proposed_note)` (`anon, authenticated`) — blochează rândul cu `FOR UPDATE`, refuză orice modificare dacă `status <> 'pending'` sau `now() >= start_time`, salvează decizia și trimite notificare live + Web Push organizatorului.
  5. `public.cancel_booking_request(p_booking_id)` (`authenticated`) — permite organizatorului anularea cererii înainte de `start_time`.

---

## 4. Locații Țintă pentru Pilot în Timișoara (Seed Inițial)

### Prioritatea 1 (fără calendar online, ușor de abordat)
| ID Venue | Bază Sportivă | Adresă | Telefon (`tel:`) | WhatsApp (`wa.me/`) |
|---|---|---|---|---|
| `venue-davia-sport` | Davia Sport | Bd. Dr. Iosif Bulbuca nr. 39 | `+40721322692` (`0721 322 692`) | `40721322692` |
| `venue-roma-sport-giroc` | RoMa Sport Club Minifotbal | Str. Asociației, Giroc | `+40721667809` (`0721 667 809`) | `40721667809` |
| `venue-alborz-sport` | Baza Sportivă Alborz | Calea Buziașului nr. 9E | `+40745625622` (`0745 625 622`) | `40745625622` |
| `venue-vasport` | Vasport Timișoara | Calea Șagului nr. 175 | `+40721358605` (`0721 358 605`) | `40721358605` |
| `venue-baza-autoturisme` | Baza Sportivă Autoturisme | Str. Recoltei nr. 4 | `+40744641257` (`0744 641 257`) | `40744641257` |
| `venue-tenis-club-as` | Tenis Club As Timișoara | Str. Hebe, Timișoara | `+40256454716` (`0256 454 716`) | *Fără (număr fix → doar `tel:`)* |

### Prioritatea 2 (site existent, flux încă manual sau greoi)
| ID Venue | Bază Sportivă | Adresă | Telefon (`tel:`) | WhatsApp (`wa.me/`) |
|---|---|---|---|---|
| `venue-premier-arena` | Premier Arena | Str. Inului, Moșnița Nouă | `+40740153943` (`0740 153 943`) | `40740153943` |
| `venue-baza-neferprod` | Teren Fotbal Freidorf / Neferprod | Zona Freidorf (`bazasportivaneferprod.ro`) | Verificat la seed / link site | Verificat la seed / `undefined` |
| `venue-tivoli-tenis` *(existent)* | Tenis Club Tivoli | Str. Ghirodei nr. 32 | `+40755092021` (`0755 092 021`) | `40755092021` |
| `venue-helios-sport` *(existent)* | Helios Sport Club | Bd. Dr. Iosif Bulbuca nr. 21 | `+40731944227` (`0731 944 227`) | `40731944227` |

**De evitat în pilot (au deja sisteme digitale proprii):** Padel Center Timișoara, Tonomatul de Fotbal, Stadion Galaxy Timișoara, CB Tennis, Friends Arena (`venue-friends-arena`) — rămân în hartă cu `isPartner: false` și `bookingMode: 'none'`.

---

## 5. Monetizare Planificată
- **Pilot gratuit 30–60 de zile** pentru primele baze (*„vă aducem jucători, nu vă schimbăm caietul”*).
- **Ulterior:** badge vizibil („Rezervare directă”) + listare prioritară pe hartă + calendar live pe abonament fix lunar (**100–200 RON/lună**).

---

## 6. Checklist Tehnic & QA înainte de Demo B2B
1. Fișier static `public/og-image.png` (`1200×630 px`, PNG `< 200 KB`) + meta tag-uri complete Open Graph & Twitter Card în `index.html` pentru preview curat pe WhatsApp / Instagram.
2. Verificare completă mobil + desktop: hartă, filtre, creare meci, flux Request-to-Book → `/confirm/<token>` (inclusiv protecția read-only după confirmare/respingere sau după `start_time`), izolare RLS pentru `organizer_phone`, butoane `wa.me/` vs `tel:` și zero erori în consolă.
