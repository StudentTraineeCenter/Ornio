# Graph Report - Ornio  (2026-11-23)

## Corpus Check
- Corpus is ~10,939 words - fits in a single context window. You may not need a graph.

## Summary
- 237 nodes · 442 edges · 15 communities (11 shown, 4 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 9 edges (avg confidence: 0.83)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Frontend Dependencies
- Backend Runtime
- Frontend Components
- API Operations
- Mock Data Models
- App TypeScript Config
- Node TypeScript Config
- Backend Dependencies
- Branding and Assets
- Frontend Scripts
- Project Guidance
- TypeScript Project Config
- Social Icons
- Ornio Overview

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 18 edges
2. `compilerOptions` - 15 edges
3. `react-router-dom` - 12 edges
4. `latency()` - 11 edges
5. `lucide-react` - 10 edges
6. `@tanstack/react-query` - 9 edges
7. `getZapisnik()` - 9 edges
8. `getPtaky()` - 8 edges
9. `ZapisnikForm()` - 8 edges
10. `ZapisnikPage()` - 8 edges

## Surprising Connections (you probably didn't know these)
- `Frontend HTML Application Shell` --semantically_similar_to--> `React Logo Asset`  [INFERRED] [semantically similar]
  frontend/index.html → frontend/src/assets/react.svg
- `Graphify Repository Guidance` --conceptually_related_to--> `React TypeScript Vite Template`  [INFERRED]
  .github/copilot-instructions.md → frontend/README.md
- `Frontend HTML Application Shell` --references--> `Vite Brand Favicon`  [EXTRACTED]
  frontend/index.html → frontend/public/favicon.svg
- `Dark Purple Layered Hero Visual` --semantically_similar_to--> `Vite Brand Favicon`  [INFERRED] [semantically similar]
  frontend/src/assets/hero.png → frontend/public/favicon.svg
- `React Logo Asset` --semantically_similar_to--> `Vite Logo Asset`  [INFERRED] [semantically similar]
  frontend/src/assets/react.svg → frontend/src/assets/vite.svg

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Frontend Vite Toolchain** — frontend_readme_react, frontend_readme_vite_react_plugin, frontend_index_app_shell, frontend_src_assets_vite_vite_logo [INFERRED 0.85]
- **Python Backend API Stack** — backend_requirements_backend_stack, backend_requirements_fastapi, backend_requirements_uvicorn, backend_requirements_pydantic, backend_requirements_sqlalchemy, backend_requirements_psycopg [EXTRACTED 1.00]

## Communities (15 total, 4 thin omitted)

### Community 0 - "Frontend Dependencies"
Cohesion: 0.07
Nodes (41): dependencies, lucide-react@^1.72.0, react-dom@^19.3.1, react-router-dom@^7.18.5, tailwind@^4.0.0, tailwindcss@^4.3.5, @tailwindcss/vite@^4.3.5, @tanstack/react-query@^5.107.1 (+33 more)

### Community 1 - "Backend Runtime"
Cohesion: 0.10
Nodes (13): Settings, Base, get_db(), default_health(), health(), health_db(), Lokality, Ptaky (+5 more)

### Community 2 - "Frontend Components"
Cohesion: 0.14
Nodes (20): react@^19.3.1, getHnizdiciPtak(), getPtak(), getZapisniky(), App(), DruhSearch(), HnizdiciWidget(), ZapisnikList() (+12 more)

### Community 3 - "API Operations"
Cohesion: 0.17
Nodes (25): addSpatreni(), createZapisnik(), deleteZapisnik(), getLokality(), getPtaky(), getZapisnik(), latency(), ulozSpatreni() (+17 more)

### Community 4 - "Mock Data Models"
Cohesion: 0.15
Nodes (23): LOK, lokality, PTAK, ptaky, spatreni, TYP, typyPtaku, USER_ID (+15 more)

### Community 5 - "App TypeScript Config"
Cohesion: 0.10
Nodes (19): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+11 more)

### Community 6 - "Node TypeScript Config"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 7 - "Backend Dependencies"
Cohesion: 0.29
Nodes (6): FastAPI, OpenTelemetry, psycopg, Pydantic, SQLAlchemy, Uvicorn

### Community 8 - "Branding and Assets"
Cohesion: 0.33
Nodes (7): Frontend HTML Application Shell, React Root Mount Point, Fraunces and Inter Typography, Vite Brand Favicon, Dark Purple Layered Hero Visual, React Logo Asset, Vite Logo Asset

### Community 9 - "Frontend Scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, lint, preview

### Community 10 - "Project Guidance"
Cohesion: 0.40
Nodes (3): React TypeScript Vite Template, React Compiler, Vite React Plugin

## Knowledge Gaps
- **11 isolated node(s):** `Ornio`, `psycopg`, `Pydantic`, `Uvicorn`, `OpenTelemetry` (+6 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 80 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react-router-dom` connect `Frontend Components` to `Frontend Dependencies`, `API Operations`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **What connects `Ornio`, `psycopg`, `Pydantic` to the rest of the system?**
  _11 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Frontend Dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.06976744186046512 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `Frontend Components` to `Frontend Dependencies`, `API Operations`?**
  _High betweenness centrality (0.042) - this node is a cross-community bridge._
- **Should `Backend Runtime` be split into smaller, more focused modules?**
  _Cohesion score 0.09581646423751687 - nodes in this community are weakly interconnected._
- **Why does `@tanstack/react-query` connect `Frontend Components` to `Frontend Dependencies`, `API Operations`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._
- **Should `Frontend Components` be split into smaller, more focused modules?**
  _Cohesion score 0.14112903225806453 - nodes in this community are weakly interconnected._