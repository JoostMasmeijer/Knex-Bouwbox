# K'NEX Bouwbox

Een web-app (PWA) om met K'NEX te bouwen: zoek wat je wilt maken en bouw het stap voor stap,
in 3D of uit het officiële boekje. Werkt daarna ook zonder internet.

## Wat het doet

- **Zoeken op wat je maakt** (dino, boot, reuzenrad) over alle boekjes heen, met filter op leeftijd,
  thema en de dozen die je hebt (een groene strook: kan met onze doos). De leeftijden zijn eigen schattingen; per model aan te passen.
- **Bouwen in 3D**: hooguit een handvol stukjes per stap, een pijl naar de plek, draaien en zoomen.
  Losse delen (poot, kop, stoeltje) bouw je apart en klik je daarna vast.
  Uit de boekjes: alles uit doos 12418 (IJshoorntje, Vis, Kokospalm, Vliegtuig, Skiër, Raket, T. rex,
  Reuzenrad, Catamaran, Graafmachine) en de Zweefmolen.
  Eigen kleine ontwerpen: dinosaurus, luchtballon, fotocamera, reuzenrad en draaimolen.
- **Bouwen uit het boekje**: de app haalt de PDF één keer op en toont hem stap voor stap.
  Een eigen PDF toevoegen kan ook. Er staan geen boekjes in deze repository.
- **Gezin (Supabase)**: een lijstje per kind, een **kindertablet** die opent met *Wie gaat er bouwen?*,
  en een seintje op de telefoon als een kind klaar is. Alleen lijstjes en voortgang gaan naar Supabase.
  Valt het internet weg, dan bouwt het kind door en wordt alles later verstuurd.
- **Kindermodus**: geen tekst nodig. Eruit: het slotje 3 tellen vasthouden en een rekensom.

## Een model in 3D toevoegen

Onderdelen: `src/data/parts.ts` (maten in `src/lib/partShapes.ts`, gemeten in de boekjes).
Modellen: `src/data/models3d.ts`, met de `Builder`. `validate` in `src/lib/knex3d.ts` controleert
staaflengtes, sleuven, losse stukken en de inhoud van de doos; een fout model laat de test falen.
Zet daarna de leeftijd in `AGE_3D` (`src/data/builds.ts`) en maak de plaatjes met
`node scripts/pictures.mjs`. De 3D-modellen zijn nagerekend, niet in het echt nagebouwd.

## Lokaal draaien

```bash
npm install
npm run dev        # http://localhost:5173, ook op je telefoon via het adres dat Vite toont
npm test
npm run build && npm run preview   # productieversie met service worker
```

Op je iPhone via hetzelfde wifi-netwerk werkt de app, maar **niet offline en niet installeerbaar**:
service workers vragen https. Voor de echte test op de iPhone moet de app online staan (zie hieronder).

## Online zetten (GitHub Pages, net als Sportcoach)

1. Repository → Settings → Pages → Source: **GitHub Actions** (één keer).
2. Elke push naar `main` bouwt en publiceert de app (`.github/workflows/deploy.yml`).
3. De app staat op `https://<gebruiker>.github.io/Knex-Bouwbox/`.

GitHub Pages is gratis voor openbare repositories. In deze code staat geen persoonlijke data en geen PDF.

## Testen op de iPhone

1. Open het adres in **Safari** → deel-knop → **Zet op beginscherm**.
2. Open de app vanaf het beginscherm, kies een model en open het boekje.
3. Zet de iPhone in vliegtuigmodus, sluit de app helemaal en open hem opnieuw: het boekje moet openen.
4. Kijk bij ⚙︎ onder Hulp of "Op het beginscherm" en "Opslag blijvend" groen zijn.

## Supabase (gezin, lijstjes, seintjes)

Eigen project, los van andere apps. `.env` bevat alleen publieke waarden (URL, publishable key,
VAPID public key); alle tabellen hebben Row Level Security. Geheimen (VAPID private key) staan als
Supabase secret.

- Database: `supabase/migrations/` · Edge Function: `supabase/functions/notify`
- Workflow **Keep Supabase awake**: twee keer per week een ping, zodat het gratis project niet pauzeert.
- Workflow **Backend (Supabase)**: rolt database en functie uit zodra `SUPABASE_ACCESS_TOKEN` (en voor de
  database `SUPABASE_DB_PASSWORD`) als GitHub-secret staan. Zonder token slaat hij zichzelf over; met token maar
  zonder databasewachtwoord wordt hij rood, want dan moet je nieuwe migraties zelf uitvoeren.
