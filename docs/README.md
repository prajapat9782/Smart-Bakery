# Smart Bakery AI — Phase 0 design documents

| Document | Status |
|---|---|
| [PROJECT_REQUIREMENTS.md](./PROJECT_REQUIREMENTS.md): PRD digest, what we need, gaps, open decisions | ✅ v1 |
| [erd/ERD.md](./erd/ERD.md): data model decisions, table catalog, state machines, transaction and locking rules | ✅ v0.1 draft |
| [erd/schema.sql](./erd/schema.sql): MySQL 8 DDL, 82 tables (source of truth) | ✅ v0.1 draft |
| [erd/diagrams.md](./erd/diagrams.md): Mermaid ER diagrams per domain (generated) | ✅ |
| [api/README.md](./api/README.md): API conventions, auth (web cookies + mobile tokens), errors, idempotency, AI tool contract, realtime, jobs | ✅ v0.1 draft |
| [api/openapi.yaml](./api/openapi.yaml): OpenAPI 3.1 contract, 248 operations (generated) | ✅ v0.1 draft |
| [api/api-reference.html](./api/api-reference.html): browsable API reference (open in a browser) | ✅ |
| [api/ENDPOINTS.md](./api/ENDPOINTS.md): endpoint catalog with permissions and phase | ✅ |
| [rbac/PERMISSION_MATRIX.md](./rbac/PERMISSION_MATRIX.md): role × permission matrix, segregation-of-duties rules, notification routing | ✅ v0.1 draft |
| [rbac/permissions.yaml](./rbac/permissions.yaml): matrix source → DB seed + Flutter constants | ✅ |
| [wireframes/WIREFRAMES.md](./wireframes/WIREFRAMES.md): navigation, 34-page inventory, 12 web + 12 mobile wireframes | ✅ v0.1 draft |
| Owner confirmation of business rules (PROJECT_REQUIREMENTS §7.1, ERD §8) and of the default role grants | ⏳ waiting on owner |

## Regenerating generated files

Run from the repo root. CI fails if these are out of date.

```bash
python3 docs/api/tools/build_openapi.py > docs/api/openapi.yaml
```

```bash
python3 docs/api/tools/gen_endpoints.py docs/api/openapi.yaml > docs/api/ENDPOINTS.md
```

```bash
python3 docs/erd/tools/sql_to_mermaid.py docs/erd/schema.sql > docs/erd/diagrams.md
```

```bash
python3 docs/rbac/tools/gen_matrix.py
```
