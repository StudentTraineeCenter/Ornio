# Ornio - CZ

**Ornitologický deník a encyklopedie ptáků** v jedné webové aplikaci. Najděte druh podle jména, zaznamenejte pozorování v terénu a vraťte se k výletu na mapě. Ornio má české rozhraní se světlým a tmavým režimem.

## Co Ornio umí


### Poznávání ptáků

- **Úvodní stránka** střídá fotografie ptáků. Na počítači si můžete lupou pod kurzorem prohlédnout detaily peří. Do encyklopedie se dostanete bez registrace.
- **Encyklopedie** obsahuje po načtení výchozích dat 66 druhů ve 20 skupinách. Hledejte podle českého, latinského nebo slovenského názvu. Karty druhů uvádějí poznávací znaky, rozšíření, biotop, biologii, potravu, status a dobu hnízdění podle dostupných údajů. Fotografie z Wikimedia Commons mají odkazy na zdroje a licence.
- **Právě hnízdící druhy** v postranním panelu vychází z obvyklé doby hnízdění pro aktuální měsíc. Přehled nepotvrzuje hnízdění na konkrétním místě.

### Deník a mapa

- **Výlety** mohou trvat několik hodin i více dní. Při vytváření nebo úpravě výletu vyberte začátek a konec, přidejte poznámky a označte místo na mapě OpenStreetMap. Můžete vyhledat obec nebo použít polohu zařízení. Nominatim pomáhá určit název lokality.
- **Spatření** má vlastní čas, druh a volitelně počet jedinců, poznámku a soukromou fotografii. Fotku můžete vybrat nebo pořídit na podporovaném zařízení. Stejný druh lze zaznamenat opakovaně, otevřít jeho kartu nebo jednotlivý záznam smazat.
- **Mapa výletů** seskupuje blízké značky s fotografiemi ptáků. Filtrujte podle přátel, druhů a období. Výlet je ve výchozím nastavení soukromý. Zpřístupnit ho můžete přátelům nebo všem přihlášeným uživatelům. Poznámky a vlastní fotografie se na sdílené mapě nezobrazují.

### Profily, přátelé a chaty

- **Profil** obsahuje uživatelské jméno, jméno a příjmení, volitelnou fotku a krátký popis. Můžete nastavit, zda přátelé uvidí, že jste online.
- **Přátelé a chaty** umožňují vyhledat uživatele, poslat nebo vyřídit žádost o přátelství a po přijetí si psát v reálném čase. V konverzacích můžete sdílet fotky i karty druhů, sledovat přečtení, upravit text a mazat vlastní zprávy.

### Ornitologické stanice a výzkum

- **Stanice** mají veřejný profil a týmovou schránku. Přihlášky a změny údajů kontroluje administrátor aplikace. Správci stanic zvou členy, přidělují role a spravují profil, logo a titulní fotografii. Tým může přidělovat konverzace operátorům.
- **Výzkum a sdílení dat** je ve výchozím nastavení vypnuté. V profilu si zvolíte jednu stanici ručně nebo podle doporučené nejbližší stanice. Sdílení je nezávislé na viditelnosti výletu a může zahrnout i soukromé výlety. Můžete zahrnout starší záznamy, vyloučit výlet nebo odvolat příspěvek.
- **Výzkumný přehled** nabízí správcům a výzkumníkům filtry podle druhu a období, grafy, součty jedinců, teplotní mapu a export CSV s historií. Mapa ukazuje četnost záznamů, nikoli hustotu populace.
- **Ochrana druhů** se nastavuje v administraci jednotlivě nebo hromadně. Běžné druhy umožňují přesnou polohu, citlivé ji zaokrouhlí na 0,1° a nezařazené ji skryjí. Na sdílené mapě, ve výzkumu a v nových exportech platí pro celý výlet nejpřísnější úroveň. Autor vidí vlastní polohu přesně.

## Zdroj informací o ptácích

ŠŤASTNÝ, Karel a KRIŠTÍN, Anton. Ptáci Česka a Slovenska: Ottův obrazový atlas : se zvukovými záznamy. Praha: Ottovo nakladatelství, 2021. ISBN 978-80-7451-866-9.

Autoři a licence fotografií jsou uvedeni přímo u snímků.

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

Výchozí `seed.sql` doplní druhy a skupiny. Při opakování aktualizuje údaje podle latinského názvu a zachová ID. Ukázkové účty, výlety a pozorování jsou volitelné. Pro přihlášení si založte vlastní účet.

Pro existující databázi použijte jen chybějící migrace odpovídající verzi aplikace. Soubor `encyclopedia.sql` přejmenovává původní sloupce a `sighting_photos.sql` přidává klíč fotografie. Před změnami databázi zálohujte.

### 3. Konfigurace backendu

Vytvořte `backend/.env` podle následujícího vzoru. Upravte přihlašovací údaje podle své instalace PostgreSQL. Soubor s hesly a klíči neukládejte do Gitu.

```dotenv
PGHOST={}
PGPORT={}
PGDATABASE={}
PGUSER={}
PGPASSWORD={}
PGSSLMODE={}
SECRET_KEY={}
ACCESS_TOKEN_EXPIRE_MINUTES={}
CORS_ORIGINS={}
```

Hodnotu `SECRET_KEY` vygenerujte jednou a výstup vložte do souboru místo zástupného textu. Tento klíč je povinný, i když v `backend/.env.example` chybí.

```powershell
py -3.13 -c "import secrets; print(secrets.token_urlsafe(48))"
```

Každé `{}` nahraďte vlastní hodnotou. Port a platnost tokenu v minutách jsou čísla. Do `CORS_ORIGINS` zadejte povolené adresy včetně protokolu a portu, oddělené čárkou. Pro samostatný Vite povolte jeho adresu.

**Volitelná nastavení** přidejte jen při použití příslušné služby.

```dotenv
AZURE_STORAGE_ACCOUNT_URL={}
AZURE_AVATAR_CONTAINER={}
NOMINATIM_URL={}
```

Bez adresy Azure se při lokálním vývoji ukládají profilové fotky, fotky z chatů a pozorování do `~/.ornio`. Ověřovací dokumenty a obrázky stanic vyžadují Azure Blob Storage. Připravte soukromé kontejnery `avatars`, `chat-images`, `sighting-images`, `station-verification` a `station-images`. Aplikace se přihlašuje přes `DefaultAzureCredential`. Udělte používané identitě oprávnění ke čtení, zápisu a mazání objektů. `NOMINATIM_URL` mění službu pro vyhledávání lokalit.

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
5. Ověřte, že se soukromý výlet zobrazí na vaší mapě. Z druhého účtu zkontrolujte viditelnost po přijetí žádosti o přátelství a změně výletu na „Pro přátele“.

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
| PUT | `/profiles/me` | Úprava profilu a fotografie |
| GET | `/users/search` | Hledání uživatelů |
| GET, POST | `/friends/requests` | Žádosti o přátelství |
| GET | `/friends` | Seznam přátel |
| GET, POST | `/chat/{peer}/messages` | Zprávy přátel |
| WS | `/chat/live` | Aktualizace chatu |
| GET | `/lokality/search` | Vyhledání místa |
| GET | `/lokality/reverse` | Obec podle souřadnic |
| DELETE | `/zapisniky/{zapisnik_id}/spatreni/{spatreni_id}` | Smazání spatření |
| POST | `/zapisniky/with-photos` | Výlet s fotografiemi |
| PUT | `/zapisniky/{trip_id}/with-photos` | Úprava výletu s fotografiemi |
| POST | `/zapisniky/{trip_id}/spatreni/with-photos` | Spatření s fotografií |
| GET | `/zapisniky/{trip_id}/spatreni/{sighting_id}/photo` | Soukromá fotografie |
| GET | `/map/trips` | Výlety dostupné na mapě |
| GET | `/directory` | Ověřené stanice |
| POST | `/stations` | Přihláška stanice |
| GET | `/stations/admin` | Kontrola přihlášek |
| GET, POST | `/team/{sid}/staff` | Členové a pozvánky |
| GET, POST | `/station-chat/{sid}` | Komunikace se stanicí |
| GET, PUT | `/research/me` | Nastavení sdílení |
| DELETE | `/research/me/{sighting}` | Odvolání příspěvku |
| GET, PUT | `/research/species` | Ochrana druhů |
| GET | `/research/{sid}/dashboard` | Přehled výzkumu |
| GET | `/research/{sid}/export` | Export CSV |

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

Pro větší změny vytvořte větev `feature/*` z aktuální větve `development`. Vývojovou a produkční databázi udržujte odděleně.

## Nasazení do Azure

### 1. Připravte infrastrukturu a databázi

V jedné skupině prostředků vytvořte Linux App Service Plan, Web App s Pythonem 3.13, Azure Database for PostgreSQL Flexible Server a účet úložiště typu StorageV2. Frontend i API poběží v jedné Web App. Zapněte HTTPS Only.

Povolte spojení z Web App k databázi a úložišti. Pokud používáte veřejný přístup k PostgreSQL, povolte ve firewallu odchozí IP adresy Web App a po dobu instalace také IP adresu správce. Připojujte se přes TLS.

Vytvořte prázdnou databázi `ornio`. V klientovi psql připojeném k této databázi spusťte z kořene projektu nejprve `\i database/schema.sql` a poté `\i database/seed.sql`. U existující databáze nejprve vytvořte zálohu a naplánujte potřebné migrace. GitHub Actions je nespouští.

### 2. Nastavte soukromé kontejnery a oprávnění IAM

V účtu úložiště otevřete **Data storage → Containers**. Vytvořte následující kontejnery s úrovní přístupu **Private** a na účtu zakažte anonymní přístup k objektům blob.

| Kontejner | Obsah |
| --- | --- |
| `avatars` | Profilové fotografie uživatelů |
| `chat-images` | Obrázky ve zprávách |
| `sighting-images` | Fotografie u spatření |
| `station-verification` | Neveřejné podklady k ověření stanic |
| `station-images` | Obrázky profilů stanic |

1. Ve **Web App → Identity → System assigned** zapněte identitu a uložte změnu.
2. U každého kontejneru otevřete **Access control (IAM) → Add → Add role assignment** a vyberte **Storage Blob Data Contributor**.
3. V části **Members** zvolte **Managed identity → Select members → App Service**, vyberte svou Web App a potvrďte **Review + assign**. [Návod k přiřazení role](https://learn.microsoft.com/en-us/azure/storage/blobs/assign-azure-role-data-access)
4. Backend používá `DefaultAzureCredential`. Přístupový klíč úložiště není potřeba. Po přidělení role může chvíli trvat, než se oprávnění projeví.

### 3. Nakonfigurujte Web App

V **Settings → Environment variables → App settings** přidejte proměnné z části Lokální spuštění. Každé `{}` nahraďte skutečnou hodnotou. Použijte plný název serveru PostgreSQL, pro `PGSSLMODE` alespoň `require`, samostatný produkční `SECRET_KEY` a pro `CORS_ORIGINS` adresu aplikace včetně HTTPS bez cesty. Do `AZURE_STORAGE_ACCOUNT_URL` zkopírujte adresu služby Blob z účtu úložiště bez názvu kontejneru. `AZURE_AVATAR_CONTAINER` nastavte na `avatars`.

Zapněte `SCM_DO_BUILD_DURING_DEPLOYMENT`, aby Oryx nainstaloval závislosti z kořenového `requirements.txt`. V **Settings → Configuration → General settings → Startup Command** vložte [spouštěcí příkaz](https://learn.microsoft.com/en-us/azure/app-service/configure-language-python) a změny uložte.

```bash
python -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000
```

### 4. Nasaďte a ověřte aplikaci

V [GitHub Actions nastavte přihlášení přes OIDC](https://learn.microsoft.com/en-us/azure/app-service/deploy-github-actions) pro repozitář a větev `master`. Identitě pro nasazení přidělte roli **Website Contributor** na úrovni Web App. Do GitHub Actions secrets uložte ID klienta, tenanta a předplatného pod přesnými názvy z kroku `azure/login` v `.github/workflows/master_ornio.yml`. Při nasazení do jiné Web App upravte také `app-name` a `slot-name`.

Po otestování slučte `development` do `master`. Workflow sestaví frontend s prázdným `VITE_API_URL`, takže API používá stejnou doménu. Po nasazení do slotu Production ověřte odpověď HTTP 200 na `/health`, načtení druhů v encyklopedii a nahrání i načtení zkušební fotografie u spatření. Při chybě zkontrolujte výstup GitHub Actions a **Web App → Monitoring → Log stream**.

## Plánované funkce

- Vícefaktorové ověřování (MFA) při přihlašování.
- Odesílání e-mailů přes SMTP server, například potvrzení o úspěšné registraci, upozornění na žádosti o přátelství a pozvánky do týmu stanice.
- Registrace a přihlášení pomocí účtu Google nebo Apple.
- Určování druhu ptáka z fotografie pomocí strojového učení.

# Ornio - EN

**Ornio combines a birdwatching journal and a field guide.** Look up a species, record a sighting in the field and revisit the trip on a map. The interface is in Czech and supports light and dark modes.

## Features


### Explore the field guide

- **The landing page** cycles through wildlife photographs. On desktop, move the cursor over a bird to magnify its plumage. Open the field guide without creating an account.
- **The field guide** includes 66 species in 20 groups after seeding. Search by Czech, scientific or Slovak name. Species profiles cover identification, range, habitat, biology, diet, seasonal status and nesting months where available. Wikimedia Commons photographs include source and license links.
- **Právě hnízdící druhy** lists species whose usual nesting season includes the current month. The sidebar widget cannot confirm nesting at a particular site.

### Journal and map

- **Trips** can span hours or several days. Set start and end times, add notes and mark a location on OpenStreetMap. Search for a town or use your device location. Nominatim helps identify the locality.
- **Sightings** record a species and time, with an optional count, note and private photo. Select an image or take one on a supported device. Record the same species several times, open its field guide entry or delete individual sightings.
- **The trip map** clusters nearby bird-photo markers. Filter by friend, species and date range. Trips start private. You can share them with friends or all signed-in users. Personal notes and sighting photos stay off the shared map.

### Profiles, friends and chats

- **Profiles** include a username, first and last names, an optional picture and a short bio. Choose whether friends can see when you are online.
- **Friends and chats** let you find people and send or respond to friend requests. Once connected, exchange messages in real time, share photos and species cards, check read receipts, edit text and delete your messages.

### Ornithological stations and research

- **Stations** have a public profile and shared inbox. An application administrator reviews applications and profile changes. Station administrators invite members, assign roles and manage the profile, logo and cover photo. The team can assign conversations to operators.
- **Research sharing** is off by default. Choose one station in your profile or use the nearest-station suggestion. Consent is independent of map visibility and can include private trips. You can include past observations, exclude a trip or withdraw a contribution.
- **The research dashboard** gives station administrators and researchers species and date filters, charts, reported bird counts, a heatmap, CSV downloads and export history. The heatmap shows observation frequency, not population density.
- **Species protection** can be set individually or in bulk. Common species allow exact coordinates, sensitive species round them to 0.1°, and unclassified species hide them. The strictest rule applies to the whole trip on shared maps, in research and in new exports. Owners retain their exact locations.

## Field guide source

ŠŤASTNÝ, Karel a KRIŠTÍN, Anton. Ptáci Česka a Slovenska: Ottův obrazový atlas : se zvukovými záznamy. Praha: Ottovo nakladatelství, 2021. ISBN 978-80-7451-866-9.

Photo credits and licenses appear alongside each image.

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

By default, `seed.sql` populates species and groups. Running it again updates entries by scientific name and preserves IDs. Demo users, trips and sightings are optional. Register your own account to sign in.

For an existing database, apply only outstanding migrations for your application version. `encyclopedia.sql` renames the original columns and `sighting_photos.sql` adds the photo key. Back up the database before migrating.

### 3. Configure the backend

Create `backend/.env` using the example below. Replace the placeholders and adjust the connection settings for your local PostgreSQL installation. Keep credentials and secret keys out of Git.

```dotenv
PGHOST={}
PGPORT={}
PGDATABASE={}
PGUSER={}
PGPASSWORD={}
PGSSLMODE={}
SECRET_KEY={}
ACCESS_TOKEN_EXPIRE_MINUTES={}
CORS_ORIGINS={}
```

Generate a key once and paste the output into `SECRET_KEY`. This setting is required even if your copy of `backend/.env.example` omits it.

```powershell
py -3.13 -c "import secrets; print(secrets.token_urlsafe(48))"
```

Replace each `{}` with your own value. The port and token lifetime in minutes are integers. Set `CORS_ORIGINS` to a comma-separated list of allowed origins including scheme and port. Include the Vite origin if running it separately.

**Optional settings** can be omitted when using the defaults.

```dotenv
AZURE_STORAGE_ACCOUNT_URL={}
AZURE_AVATAR_CONTAINER={}
NOMINATIM_URL={}
```

Without an Azure account URL, local development stores profile, chat and sighting photos under `~/.ornio`. Station documents and station images require Azure Blob Storage. Provision private containers named `avatars`, `chat-images`, `sighting-images`, `station-verification` and `station-images`. The app uses `DefaultAzureCredential`. Grant the identity permission to read, write and delete blobs. `NOMINATIM_URL` overrides the location search service.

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
5. Check that your private trip appears on your map. Use a second account to verify access after accepting a friend request and changing the trip to friends-only.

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
| PUT | `/profiles/me` | Update profile and avatar |
| GET | `/users/search` | Find users |
| GET, POST | `/friends/requests` | List or send friend requests |
| GET | `/friends` | List friends |
| GET, POST | `/chat/{peer}/messages` | Read or send direct messages |
| WS | `/chat/live` | Live chat updates |
| GET | `/lokality/search` | Find a location |
| GET | `/lokality/reverse` | Look up a locality by coordinates |
| DELETE | `/zapisniky/{zapisnik_id}/spatreni/{spatreni_id}` | Delete a sighting |
| POST | `/zapisniky/with-photos` | Create a trip with photos |
| PUT | `/zapisniky/{trip_id}/with-photos` | Edit a trip with photos |
| POST | `/zapisniky/{trip_id}/spatreni/with-photos` | Add a sighting with a photo |
| GET | `/zapisniky/{trip_id}/spatreni/{sighting_id}/photo` | Fetch a private photo |
| GET | `/map/trips` | List visible trips |
| GET | `/directory` | List verified stations |
| POST | `/stations` | Apply to register a station |
| GET | `/stations/admin` | Review station applications |
| GET, POST | `/team/{sid}/staff` | List or invite staff |
| GET, POST | `/station-chat/{sid}` | Read or send station messages |
| GET, PUT | `/research/me` | View or change research sharing |
| DELETE | `/research/me/{sighting}` | Withdraw a contribution |
| GET, PUT | `/research/species` | Manage species protection |
| GET | `/research/{sid}/dashboard` | Research dashboard |
| GET | `/research/{sid}/export` | Download CSV |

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

For larger changes, branch `feature/*` from the latest `development`. Keep development and production databases separate.

## Azure deployment

### 1. Provision the services and database

Create a Linux App Service Plan, a Python 3.13 Web App, an Azure Database for PostgreSQL Flexible Server and a StorageV2 account in one resource group. The Web App serves both the frontend and API. Enable HTTPS Only.

Allow the Web App to reach PostgreSQL and Blob Storage. For public PostgreSQL networking, allow the Web App’s outbound IP addresses through the database firewall and temporarily allow the administrator’s IP during setup. Connect over TLS.

Create an empty `ornio` database. From the repository root, connect psql to that database and run `\i database/schema.sql` followed by `\i database/seed.sql`. For an existing database, take a backup and plan the required migrations. GitHub Actions does not run them.

### 2. Configure private containers and IAM

Open **Data storage → Containers** in the storage account. Create the following containers with **Private** access and disable anonymous blob access on the account.

| Container | Contents |
| --- | --- |
| `avatars` | User profile photos |
| `chat-images` | Chat attachments |
| `sighting-images` | Sighting photos |
| `station-verification` | Confidential station verification documents |
| `station-images` | Station profile images |

1. Open **Web App → Identity → System assigned**, enable the identity and save.
2. On each container, open **Access control (IAM) → Add → Add role assignment** and choose **Storage Blob Data Contributor**.
3. Under **Members**, choose **Managed identity → Select members → App Service**, select your Web App and confirm **Review + assign**. [Role assignment guide](https://learn.microsoft.com/en-us/azure/storage/blobs/assign-azure-role-data-access)
4. The backend uses `DefaultAzureCredential` without a storage account key. Allow time for role assignments to take effect.

### 3. Configure the Web App

Under **Settings → Environment variables → App settings**, add the variables listed in Run locally. Replace each `{}` with its deployment value. Use the full PostgreSQL hostname, at least `require` for `PGSSLMODE`, a separate production `SECRET_KEY` and the HTTPS origin without a path for `CORS_ORIGINS`. Copy the account’s Blob service endpoint into `AZURE_STORAGE_ACCOUNT_URL` without a container name. Set `AZURE_AVATAR_CONTAINER` to `avatars`.

Enable `SCM_DO_BUILD_DURING_DEPLOYMENT` so Oryx installs dependencies from the root `requirements.txt`. Under **Settings → Configuration → General settings → Startup Command**, paste the [startup command](https://learn.microsoft.com/en-us/azure/app-service/configure-language-python) and save.

```bash
python -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000
```

### 4. Deploy and verify

Configure [GitHub Actions authentication via OIDC](https://learn.microsoft.com/en-us/azure/app-service/deploy-github-actions) for the repository and the `master` branch. Grant the deployment identity **Website Contributor** at Web App scope. Store the client, tenant and subscription IDs in GitHub Actions secrets using the exact names referenced by `azure/login` in `.github/workflows/master_ornio.yml`. For a different deployment target, update `app-name` and `slot-name` too.

After testing, merge `development` into `master`. The workflow builds the frontend with an empty `VITE_API_URL` so API calls use the same origin. After deployment to Production, check that `/health` returns HTTP 200, the encyclopedia loads species and you can upload and retrieve a test sighting photo. For failures, inspect the GitHub Actions output and **Web App → Monitoring → Log stream**.

## Roadmap

- Multi-factor authentication (MFA) at sign-in.
- Email notifications through an SMTP server, including registration confirmations, friend requests and invitations to join a station team.
- Registration and sign-in with a Google or Apple account.
- Bird identification from photos using machine learning.
