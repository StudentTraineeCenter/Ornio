# Ornio - CZ

**Ornitologický deník a encyklopedie ptáků** v jedné webové aplikaci. Při výletu si zaznamenáte, kde a kdy jste jednotlivé druhy pozorovali. Z každého pozorování se můžete vrátit přímo na kartu druhu a ověřit si jeho určovací znaky.

## Co Ornio umí

- **Encyklopedie** je dostupná i bez přihlášení. Druhy lze vyhledat podle českého nebo latinského názvu. Detail obsahuje fotografii, určovací znaky, rozšíření, potravu a kalendář hnízdění.
- **Právě hnízdící druhy** najdete v postranním panelu encyklopedie i deníku. Přehled vychází z obvyklé doby hnízdění a aktuálního měsíce. Skutečné hnízdění na konkrétní lokalitě nepotvrzuje.
- **Deník výletů** umožňuje po přihlášení vytvářet, upravovat a mazat vlastní výlety. U každého výletu se eviduje lokalita, časový interval a poznámky.
- **Jednotlivá pozorování** mají vlastní čas a poznámku. Pokud u rybníka spatříte ledňáčka ráno a znovu odpoledne, můžete obě pozorování uložit zvlášť.

Rozhraní je v češtině a podporuje světlý i tmavý režim. Fotografie se načítají z Wikimedia Commons. U každé je odkaz na zdroj a licenci. Při nedostupnosti fotografie zůstávají informace o druhu čitelné.

## Lokální spuštění

Následující příkazy jsou pro **PowerShell**. Spouštějte je z kořenového adresáře projektu, pokud není uvedeno jinak. Potřebujete Git, Python 3.13, Node.js 22 s npm a PostgreSQL s příkazem `psql`.

### 1. Instalace závislostí

```powershell
git clone --branch development https://github.com/StudentTraineeCenter/Ornio.git
cd Ornio
py -3.13 -m venv backend/.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm ci --prefix frontend
```

### 2. Příprava databáze

Pro novou lokální databázi spusťte skripty v uvedeném pořadí. Pokud databáze `ornio` již existuje, první příkaz vynechte. Schéma a ukázková data načítejte pouze do prázdné vývojové databáze.

```powershell
psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f database/create.sql
psql -U postgres -d ornio -v ON_ERROR_STOP=1 -f database/schema.sql
psql -U postgres -d ornio -v ON_ERROR_STOP=1 -f database/seed.sql
```

Skript `seed.sql` doplní mimo jiné druhy ptáků a lokality. Pro vyzkoušení deníku si v aplikaci zaregistrujte vlastní účet.

### 3. Konfigurace backendu

Vytvořte `backend/.env` podle následujícího vzoru. Upravte přihlašovací údaje podle své instalace PostgreSQL. Soubor s hesly a klíči neukládejte do Gitu.

```dotenv
PGHOST=localhost
PGPORT=5432
PGDATABASE={}
PGUSER={}
PGPASSWORD={}
PGSSLMODE=prefer
SECRET_KEY={}
ACCESS_TOKEN_EXPIRE_MINUTES=60
CORS_ORIGINS=http://localhost:5173
```

Hodnotu `SECRET_KEY` vygenerujte jednou a výstup vložte do souboru místo zástupného textu. Tento klíč je povinný, i když v `backend/.env.example` chybí.

```powershell
py -3.13 -c "import secrets; print(secrets.token_urlsafe(48))"
```

### 4. Spuštění aplikace přes FastAPI

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

Počkejte na hlášení `Application startup complete` a otevřete [Ornio](http://localhost:8000).

Při lokálním spuštění s `--reload` v Git repozitáři zavolá `lifespan()` funkci `build_local_frontend()`. Ta spustí `npm run build` s prázdnou hodnotou `VITE_API_URL`. Frontend proto posílá požadavky na stejnou adresu, ze které se načetla stránka. Funkce `serve_frontend()` obsluhuje sestavenou aplikaci z `frontend/dist`.

**Po změně souborů Reactu nebo CSS** zastavte Uvicorn pomocí Ctrl+C a spusťte ho znovu. Samotné změny ve `frontend/src` při tomto způsobu spuštění nový build nevyvolají.

Pro průběžné úpravy rozhraní můžete nechat backend běžet a ve druhém terminálu z kořene projektu spustit `npm run dev --prefix frontend`. Otevřete [vývojový server Vite](http://localhost:5173).

## Kontrola funkčnosti

1. Otevřete [stav API](http://localhost:8000/health). Očekávaná odpověď je `{"status":"ok"}`.
2. Na [kontrole databáze](http://localhost:8000/health/db) ověřte jméno připojené databáze.
3. V [encyklopedii](http://localhost:8000/encyklopedie) vyhledejte druh, otevřete jeho detail a zkontrolujte přehled hnízdění.
4. Po registraci založte výlet, přidejte dvě pozorování stejného druhu v různých časech a po obnovení stránky ověřte, že se obě uložila.

## API

Úplné schéma požadavků a odpovědí najdete v [interaktivní dokumentaci FastAPI](http://localhost:8000/docs). Pro přístup k deníku a aktuálnímu profilu je potřeba přístupový token v hlavičce `Authorization: Bearer <token>`.

| Metoda | Cesta | Účel |
| --- | --- | --- |
| POST | `/auth/register` | Registrace |
| POST | `/auth/login` | Přihlášení a získání tokenu |
| GET | `/auth/me` | Profil přihlášeného uživatele |
| GET | `/ptaky?q=ledňáček` | Vyhledávání druhů |
| GET | `/ptaky/hnizdici?mesic=5` | Druhy hnízdící v květnu. Bez parametru se použije aktuální měsíc. |
| GET | `/ptaky/{ptak_id}` | Detail druhu |
| GET | `/typy-ptaku` | Skupiny ptáků |
| GET | `/lokality` | Lokality pozorování |
| GET, POST | `/zapisniky` | Přehled vlastních výletů nebo vytvoření výletu |
| GET, PUT, DELETE | `/zapisniky/{zapisnik_id}` | Detail, úprava nebo smazání výletu |
| POST | `/zapisniky/{zapisnik_id}/spatreni` | Přidání pozorování |

## Struktura projektu

| Adresář | Obsah |
| --- | --- |
| `frontend/src/` | React, TypeScript, Tailwind CSS, React Router a TanStack Query |
| `frontend/src/api/` | HTTP klient, přihlášení a volání API |
| `backend/app/` | FastAPI, konfigurace, autentizace, modely SQLAlchemy a schémata Pydantic |
| `backend/app/routers/` | Obsluha jednotlivých skupin endpointů |
| `database/` | SQL skripty pro PostgreSQL |
| `.github/workflows/` | Sestavení a nasazení na Azure Web App |

## Vývoj a nasazení

Změny klienta se připravují ve větvi `frontend`, změny serveru ve větvi `backend`. Obě větve se slučují do `development`, kde se aplikace testuje jako celek. **Do větve `master` se slučuje pouze otestovaná větev `development`.**

Po změně v `master` spustí GitHub Actions workflow `master_ornio.yml`. Frontend se sestaví před nasazením. Na Azure se lokální automatické sestavení při startu backendu vynechává.

## Plánované funkce

- Soukromé zprávy mezi uživateli s možností přiložit nebo pořídit fotografii.
- Určování druhu ptáka z fotografie pomocí strojového učení.
- Interaktivní mapa výletů s nastavením viditelnosti.


# Ornio - EN

Ornio combines a **birdwatching journal and a field guide**. Record where and when you saw a bird, then open its species profile directly from the sighting to check the identification marks.

## Features

- **Field guide (Encyklopedie)** — Search by Czech or scientific name without signing in. Each profile includes a photograph, identification tips, distribution, diet and a nesting calendar.
- **Currently nesting species (Právě hnízdící druhy)** — The sidebar in both the field guide and the journal lists species whose typical nesting season includes the current month. The list does not confirm nesting at a specific site.
- **Trip journal (Deník)** — Sign in to create, edit and delete your trips. Each entry records the location, start and end times, and field notes.
- **Individual sightings** — Each sighting has its own time and notes. If you see a kingfisher at the same pond in the morning and again in the afternoon, you can record both encounters separately.

The interface is in Czech and supports light and dark modes. Photos load from Wikimedia Commons, with links to the source and license. Species information remains available if a photo fails to load.

## Run locally

These instructions use **PowerShell**. Start in the directory where you want to clone the project. You will need Git, Python 3.13, Node.js 22 with npm, and PostgreSQL with the `psql` command available on your PATH.

### 1. Install dependencies

```powershell
git clone --branch development https://github.com/StudentTraineeCenter/Ornio.git
cd Ornio
py -3.13 -m venv backend/.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm ci --prefix frontend
```

If you already have a checkout, open the repository root and skip the first two commands.

### 2. Set up PostgreSQL

Run the scripts in order. Skip the first command if the `ornio` database already exists. Only run the schema and seed scripts against an empty development database.

```powershell
psql -U postgres -d postgres -v ON_ERROR_STOP=1 -f database/create.sql
psql -U postgres -d ornio -v ON_ERROR_STOP=1 -f database/schema.sql
psql -U postgres -d ornio -v ON_ERROR_STOP=1 -f database/seed.sql
```

The seed script adds sample data, including bird species and observation sites. Register your own account in Ornio to try the journal.

### 3. Configure the backend

Create `backend/.env` using the example below. Replace the placeholders and adjust the connection settings for your local PostgreSQL installation. Keep credentials and secret keys out of Git.

```dotenv
PGHOST=localhost
PGPORT=5432
PGDATABASE=ornio
PGUSER=postgres
PGPASSWORD=replace_with_your_password
PGSSLMODE=prefer
SECRET_KEY=replace_with_a_random_key
ACCESS_TOKEN_EXPIRE_MINUTES=60
CORS_ORIGINS=http://localhost:5173
```

Generate a key once and paste the output into `SECRET_KEY`. This setting is required even if your copy of `backend/.env.example` omits it.

```powershell
py -3.13 -c "import secrets; print(secrets.token_urlsafe(48))"
```

### 4. Start Ornio through FastAPI

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

Wait for `Application startup complete`, then open [Ornio](http://localhost:8000).

In a local Git checkout, starting Uvicorn with `--reload` triggers `build_local_frontend()` through the FastAPI `lifespan()` hook. It runs `npm run build` with an empty `VITE_API_URL`, so the browser sends API requests to the same origin that served the page. The `serve_frontend()` function serves the compiled app from `frontend/dist`.

**After editing React or CSS**, stop Uvicorn with Ctrl+C and restart it. Changes under `frontend/src` alone do not trigger a rebuild in this setup.

For live frontend updates, keep FastAPI running and run `npm run dev --prefix frontend` from the repository root in a second terminal. Open the [Vite development server](http://localhost:5173).

## Verify your setup

1. Open [API health](http://localhost:8000/health). The expected response is `{"status":"ok"}`.
2. Check [database health](http://localhost:8000/health/db) and confirm the database name.
3. Search for a species in the [field guide](http://localhost:8000/encyklopedie), open its profile and check the nesting calendar.
4. Register an account, create a trip and record two sightings of the same species at different times. Refresh the page and confirm both sightings are still there.

## API

See the [interactive FastAPI documentation](http://localhost:8000/docs) for request and response schemas. Journal and profile requests require an access token in the `Authorization: Bearer <token>` header.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/auth/register` | Create an account |
| POST | `/auth/login` | Sign in and obtain an access token |
| GET | `/auth/me` | Get the signed-in user's profile |
| GET | `/ptaky?q=ledňáček` | Search for species by name |
| GET | `/ptaky/hnizdici?mesic=5` | List species that nest in May. Omit the month to use the current month. |
| GET | `/ptaky/{ptak_id}` | Get a species profile |
| GET | `/typy-ptaku` | List bird groups |
| GET | `/lokality` | List observation sites |
| GET, POST | `/zapisniky` | List your trips or create a trip |
| GET, PUT, DELETE | `/zapisniky/{zapisnik_id}` | View, update or delete a trip |
| POST | `/zapisniky/{zapisnik_id}/spatreni` | Add a sighting to a trip |

## Project structure

| Directory | Contents |
| --- | --- |
| `frontend/src/` | React, TypeScript, Tailwind CSS, React Router and TanStack Query |
| `frontend/src/api/` | HTTP client, authentication and API calls |
| `backend/app/` | FastAPI application, configuration, authentication, SQLAlchemy models and Pydantic schemas |
| `backend/app/routers/` | API routes grouped by resource |
| `database/` | PostgreSQL setup and seed scripts |
| `.github/workflows/` | Build and deployment workflows for Azure Web App |

## Development and deployment

Develop frontend changes on `frontend` and server changes on `backend`. Merge both into `development` for local integration testing. **Only merge tested changes from `development` into `master`.**

A push to `master` triggers the `master_ornio.yml` GitHub Actions workflow. It builds the frontend before deployment. The backend skips the local startup build on Azure.

## Roadmap

- Private messaging with photo attachments and camera capture.
- Bird identification from photos using a machine learning model.
- An interactive trip map with visibility settings for each trip.
