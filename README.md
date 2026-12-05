# K'NEX Bouwbox

Een web-app (PWA) voor K'NEX-bouwboekjes: zoek het boekje van je set, open het in de app,
en lees het daarna ook zonder internet. De app onthoudt de bladzijde en vindt de modellen
uit de inhoudsopgave, zodat je met één tik bij "de dinosaurus" bent.

## Wat werkt (proefversie 0.3)

Nieuw in 0.3:

- **Kinderlijst**: zet meerdere modellen klaar (uit verschillende boekjes). Het kind kiest zelf
  een grote fototegel; klaar = ster, begonnen = moersleutel. Start via "Voor de kinderen" op het
  beginscherm. Eén model starten kan nog steeds direct.
- **Hoe ging het?** Per model "Gelukt" of "Onderdelen tekort": in de modellenlijst, of in een balk
  bij de laatste stap. Klaar in de kindermodus telt als gelukt. Beginscherm: plank "Gebouwd".
- **Betere stappenherkenning** in de andere boekjes (labels "1 - 7", onderdelenaantallen,
  eindfoto's): fouten in de stapvolgorde over 20 boekjes van 197 naar 24 (van ~1200 stappen).
- **Huisstijl**: Bouwkoffer (geel en rood), gekozen na een proef met vier stijlen.
- **Gezin (Supabase)**: een ouder logt in (⚙︎ → Gezin, e-mail + wachtwoord). Kinderen krijgen een profiel
  (naam + dier) en een eigen lijstje; bij Modellen → **Kind** zet je een model op iemands lijstje.
  Een tablet wordt de **kindertablet**: hij opent met *Wie gaat er bouwen?*. Eruit: slotje 3 tellen
  vasthouden en een rekensom. Is een kind klaar, dan krijgt de telefoon van de ouder een **seintje**
  (Web Push; op iPhone alleen als de Bouwbox op het beginscherm staat). Alleen welke modellen en de
  voortgang gaan naar Supabase; de boekjes blijven op het apparaat.
- **3D (proef)**: het IJshoorntje (35 Model Ultimate, blz. 4) is nagebouwd als echt 3D-model: rondom
  draaien, zoomen, stap voor stap met de nieuwe onderdelen die invliegen, en per stap wat je moet pakken.
  Knop **3D** in de lezer, of direct `#/3d/12418-ijshoorntje`. Modellen staan in `src/data/models3d.ts`
  als verbindingsstukken en staven; `src/lib/knex3d.ts` controleert ze tegen de K'NEX-maten
  (sleuven per 45°, staaflengtes per √2), zodat een fout nagebouwd model de test laat falen.

Nieuw in 0.2:

- **Stappen-weergave** (standaard): de app zoekt de stappen op elke pagina en toont ze één voor één,
  schermvullend. Eerst de foto van het model ("zo wordt het"), dan stap voor stap. "Pagina" toont
  de hele pagina zoals in 0.1. Lukt het herkennen niet, dan valt de app terug op de hele pagina.
- **Kindermodus**: een ouder zet één model klaar ("Modellen" → "Voor kind"). Het kind ziet alleen
  dat model: grote foto, grote ▶, gekleurde blokjes als voortgang, een finishvlag en een
  feestscherm. Geen tekst nodig, gemaakt voor kinderen vanaf 4 jaar. Terug: slotje 3 tellen vasthouden.
- **Modellen met foto** en **Nederlandse namen** (Ferris Wheel → Reuzenrad); Engels staat eronder.

Uit 0.1:

- Catalogus met 21 officiële boekjes, zoeken op naam of setnummer.
- Boekje openen: één keer ophalen bij Basic Fun, daarna offline (IndexedDB).
- Lezer: vegen of ◀ ▶, knijpen om te zoomen, dubbeltik, scherm blijft aan.
- Telefoon rechtop: elke liggende pagina in twee helften, schermvullend.
- Bladwijzer per boekje; "Verder bouwen" op het beginscherm.
- Modellenlijst uit de inhoudsopgave (werkt bij 10 van de 20 boekjes; de rest heeft er geen).
- Eigen PDF toevoegen, of een link plakken.
- Opslag-check: is de app geïnstalleerd, blijft de opslag bewaard, hoeveel ruimte.

Nog niet: sets en import uit het prototype, sync tussen apparaten, eigen modellen invoeren.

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
2. Open de app vanaf het beginscherm, ga naar Zoeken, open een boekje.
3. Zet de iPhone in vliegtuigmodus, sluit de app helemaal en open hem opnieuw: het boekje moet openen.
4. Kijk bij ⚙︎ (Opslag-check) of "Op het beginscherm" en "Opslag blijvend" groen zijn.

## Supabase (gezin, lijstjes, seintjes)

Eigen project, los van andere apps. `.env` bevat alleen publieke waarden (URL, publishable key,
VAPID public key); alle tabellen hebben Row Level Security. Geheimen (VAPID private key) staan als
Supabase secret.

- Database: `supabase/migrations/` · Edge Function: `supabase/functions/notify`
- Workflow **Keep Supabase awake**: twee keer per week een ping, zodat het gratis project niet pauzeert.
- Workflow **Backend (Supabase)**: rolt database en functie uit zodra `SUPABASE_ACCESS_TOKEN` (en voor de
  database `SUPABASE_DB_PASSWORD`) als GitHub-secret staan. Zonder die secrets slaat hij zichzelf over.
