# Hospital API

API REST hospitalaria desarrollada como proyecto educativo de **Kopius — The Academy**. Incluye autenticación JWT, Refresh Tokens con rotación y revocación, autorización por roles, recursos hospitalarios y un pipeline de CI/CD con despliegue controlado en Railway.

**Estado del proyecto (diciembre de 2026):** versión **v1.0.1** desplegada en producción; pruebas de login, `/api/auth/me`, renovación, logout y rechazo del Refresh Token después del logout completadas. El proyecto es educativo: no implica certificación ni preparación para procesar datos médicos reales.

- **API productiva:** https://api-production-08859644.up.railway.app
- **Health:** https://api-production-08859644.up.railway.app/api/health
- **Swagger UI:** https://api-production-08859644.up.railway.app/docs
- **Contrato OpenAPI:** [`docs/openapi.yaml`](docs/openapi.yaml)
- **Repositorio:** https://github.com/fgp2001/hospital-api

> La URL productiva ejecuta el código de la **última versión promovida**. Los cambios posteriores en `main` (como esta documentación) no aparecen en Railway hasta que se publica y promueve un nuevo release.

## Tecnologías

| Capa | Tecnología |
| --- | --- |
| Backend | Node.js 24, Express 5 (ES Modules) |
| Base de datos | PostgreSQL 16, Sequelize 6 |
| Autenticación | JWT HS256, bcrypt, Refresh Token aleatorio y SHA-256 |
| Seguridad HTTP | Helmet, CORS, cookies HttpOnly, express-rate-limit, Yup |
| Desarrollo local | Docker Compose, PowerShell, pgAdmin opcional |
| Tests | Node Test Runner (`node:test`), Supertest, PostgreSQL aislado |
| Documentación API | OpenAPI y Swagger UI |
| CI/CD | GitHub Actions, Docker Buildx, GitHub Container Registry (GHCR), Railway |

## Funcionalidades y endpoints

| Recurso | Endpoints principales | Acceso |
| --- | --- | --- |
| Salud | `GET /api/health` | Público |
| Autenticación | `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout` | Público; renovación mediante cookie |
| Perfil | `GET /api/auth/me` | JWT Bearer |
| Usuarios | `GET /api/users`, `GET /api/users/search`, `GET /api/users/:id`, `POST /api/users`, `PATCH /api/users/:id`, `PATCH /api/users/:id/role`, `DELETE /api/users/:id` | ADMIN |
| Pacientes | CRUD y `GET /api/patients/search` | JWT + permisos por método |
| Médicos | CRUD y `GET /api/doctors/search` | JWT + permisos por método |
| Enfermeros | CRUD y `GET /api/nurses/search` | JWT + permisos por método |
| Especialidades | `GET /api/specialties`, `GET /api/specialties/:id` | JWT + rol autorizado |
| Turnos | CRUD de `/api/appointments` y `GET /api/appointments/search` | JWT + permisos por método |

**Roles:** `ADMIN`, `DOCTOR` y `RECEPTIONIST`. Los permisos se calculan a partir de la identidad autenticada en la base de datos; **no** se utiliza el antiguo header `x-user-role`. Para los permisos detallados por operación, consultar `src/app.js` y el contrato OpenAPI.

Los appointments relacionan pacientes y médicos; las especialidades se asocian a médicos. Las restricciones de claves foráneas evitan eliminar ciertos registros con citas asociadas.

## Instalación local (Windows / PowerShell)

### 1. Instalar dependencias y configurar variables

Requisitos: Node.js **24**, npm y Docker Desktop con Compose.

~~~powershell
 git clone https://github.com/fgp2001/hospital-api.git
 cd hospital-api
 npm ci
 Copy-Item .env.example .env
~~~

Completá `.env` con **tus propios valores de desarrollo**, sin publicarlos:

~~~dotenv
NODE_ENV=development
PORT=3000
CORS_ORIGIN=http://localhost:5173
DB_HOST=127.0.0.1
DB_PORT=5433
DB_NAME=nodepgdb
DB_USER=postgres
DB_PASSWORD=CAMBIAR_CONTRASENA_LOCAL
DB_LOGGING=false
JWT_SECRET=CAMBIAR_SECRETO_ALEATORIO
~~~

Generá un secreto distinto para cada entorno:

~~~powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
~~~

`JWT_SECRET` debe tener al menos **32 bytes**. No subir `.env`, `.env.test`, contraseñas, hashes ni tokens al repositorio.

### 2. Iniciar PostgreSQL y preparar tablas

~~~powershell
docker compose up -d --wait
npm run db:sync
npm run db:seed
~~~

La imagen local de PostgreSQL es **16.15**. Desde Windows se conecta por el puerto **5433**, para no entrar en conflicto con otras instalaciones; dentro del contenedor usa `5432`. La base de desarrollo se llama `nodepgdb`.

`db:sync` crea las estructuras que falten; no es un sistema de migraciones versionadas. No usar `sync({ force: true })`, `sync({ alter: true })` ni scripts de limpieza sobre datos de producción.

### 3. Iniciar y comprobar la API

~~~powershell
npm run dev
Invoke-RestMethod http://localhost:3000/api/health
~~~

Respuesta esperada en desarrollo:

~~~json
{"status":"ok","version":"dev"}
~~~

- Documentación interactiva: http://localhost:3000/docs
- Especificación YAML: http://localhost:3000/openapi.yaml
- Detener API: `Ctrl+C`.
- Detener PostgreSQL conservando datos: `docker compose down`.

## Pruebas automáticas

La suite usa **otra base de datos**, `hospital_test`. Creala en PostgreSQL local y prepará `.env.test` (sin subirlo a Git):

~~~dotenv
NODE_ENV=test
PORT=3000
CORS_ORIGIN=http://localhost:5173
DB_HOST=127.0.0.1
DB_PORT=5433
DB_NAME=hospital_test
DB_USER=postgres
DB_PASSWORD=CAMBIAR_CONTRASENA_LOCAL
JWT_SECRET=SECRETO_EXCLUSIVO_PARA_TESTS_DE_AL_MENOS_32_BYTES
DB_LOGGING=false
~~~

Luego ejecutá:

~~~powershell
npm test
~~~

El script `test/setup.js` verifica que las operaciones de preparación y limpieza se ejecuten contra `hospital_test`, nunca contra la base de desarrollo. La suite cubre CRUD, validaciones, roles, JWT, Refresh Token, rotación, reutilización y logout.

La colección manual de Postman está en `docs/postman/`. **No reutilizar sus credenciales de ejemplo en producción**.

## Autenticación y seguridad

### Login — POST `/api/auth/login`

Body JSON:

~~~json
{"email":"usuario@ejemplo.com","password":"CONTRASENA_DEL_USUARIO"}
~~~

Con credenciales válidas y un usuario activo, devuelve **200**:

~~~json
{"accessToken":"<JWT>","tokenType":"Bearer","expiresIn":900}
~~~

También envía un Refresh Token opaco en la cookie **`refreshToken`**. En producción es `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/auth`, con duración de **7 días**. El Access Token tiene duración de **15 minutos** y se envía como `Authorization: Bearer <JWT>`.

### Perfil — GET `/api/auth/me`

Requiere Bearer JWT y devuelve el usuario público (`id`, `name`, `email`, `role`). No se devuelve el campo `password`.

### Renovación — POST `/api/auth/refresh`

No necesita body ni Bearer Token: usa la cookie `refreshToken`. Devuelve un **nuevo Access Token** y **rota la cookie**; en PostgreSQL solamente se guarda el SHA-256 del Refresh Token. Los tokens usados se revocan. La reutilización detectada de un Refresh Token revocado provoca la revocación de otras sesiones refresh del usuario. Una cookie ausente, vencida o inválida da **401 `INVALID_REFRESH_TOKEN`**.

### Cierre de sesión — POST `/api/auth/logout`

Revoca el Refresh Token de la cookie cuando existe, borra la cookie en el cliente y responde **204 No Content**. Después, intentar renovar sin cookie devuelve **401**. El Access Token JWT emitido antes del logout podría seguir siendo válido hasta vencer (máximo 15 minutos).

**Controles adicionales:** bcrypt para contraseñas, Yup para entrada, Helmet para headers, límite de 10 intentos fallidos de login por IP cada 15 minutos (en memoria), CORS configurable y `trust proxy` en producción. El limitador en memoria no coordina múltiples réplicas; esta arquitectura de aprendizaje no sustituye una revisión de seguridad para datos sanitarios reales.

### Probar autenticación en producción

Configurar en Postman el origen `https://api-production-08859644.up.railway.app` y ejecutar, en este orden:

1. Login válido → **200**, JWT y cookie.
2. `GET /api/auth/me` con Bearer → **200**, rol correcto.
3. Refresh con cookie → **200**, token renovado.
4. Logout con cookie actual → **204**.
5. Refresh después de logout, sin cookie → **401**.

No compartir contraseñas, cookies ni JWT en issues, commits o capturas públicas.

## Infraestructura de producción en Railway

Proyecto `hospital-api`, environment `production` y dos servicios: **`api`** (Node.js) y **`Postgres`** (PostgreSQL 16 con red privada). La base **no** necesita acceso público. El servicio `api` publica un dominio HTTPS y escucha internamente en el puerto **8080**.

Variables del servicio `api`:

| Variable | Valor o fuente |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | `8080` |
| `DB_HOST` | `${{Postgres.PGHOST}}` |
| `DB_PORT` | `${{Postgres.PGPORT}}` |
| `DB_NAME` | `${{Postgres.PGDATABASE}}` |
| `DB_USER` | `${{Postgres.PGUSER}}` |
| `DB_PASSWORD` | `${{Postgres.PGPASSWORD}}` |
| `JWT_SECRET` | Secreto aleatorio de al menos 32 bytes, configurado solo en Railway |
| `DB_LOGGING` | `false` |
| `CORS_ORIGIN` | Orígenes web permitidos, separados por coma, si se utiliza frontend |

Configuración del servicio: **Healthcheck Path** `/api/health`, **Target Port** `8080`, **Pre-deploy Command** `npm run db:sync:prod`. La sincronización se usa para crear el esquema inicial, **no** para reemplazar migraciones en futuras evoluciones.

> El valor `REFRESH_TOKEN_TTL_DAYS` no se utiliza en el código actual; la duración de siete días está definida en `src/utils/refresh-token.js`. Tampoco hace falta configurar `APP_VERSION` manualmente: se incorpora a la imagen en la fase de build.

## Flujo CI/CD: build una vez, desplegar por digest

| Evento | Workflow | Resultado |
| --- | --- | --- |
| PR o push a `main` | `.github/workflows/ci.yml` | Tests Node 24 / Postgres 16 y Docker build sin publicar |
| Push de tag SemVer `vX.Y.Z` de un commit de `main` | `.github/workflows/release.yml` | Reutiliza CI, verifica tag y publica en GHCR una imagen inmutable por digest; crea GitHub *prerelease* |
| Publicación de GitHub Release (*released*) o ejecución manual desde un tag | `.github/workflows/promote.yml` | Valida imagen/digest, solicita aprobación de `production`, actualiza Railway, espera `SUCCESS` y hace smoke test |

La imagen de producción tiene formato:

~~~text
ghcr.io/fgp2001/hospital-api:<VERSION>
~~~

Ejemplo del release desplegado:

~~~text
ghcr.io/fgp2001/hospital-api:1.0.1
~~~

**No sobrescribir ni mover tags ya publicados.** Una nueva versión implica un nuevo tag. Un PR mergeado a `main` no despliega automáticamente.

### Publicar una nueva versión

1. Crear una rama, abrir PR, esperar los dos jobs verdes y fusionar a `main`.
2. Actualizar `main` local y verificar el estado limpio.
3. Crear un tag anotado **nuevo**, en un commit de `main`:

~~~powershell
git switch main
git pull origin main
git status
git tag -a vX.Y.Z -m "Hospital API vX.Y.Z"
git push origin vX.Y.Z
~~~

4. Esperar los tres jobs verdes en **Release**. Confirmar que el digest del GHCR aparece en el GitHub Release.
5. Convertir el *prerelease* en release publicado para disparar **Promote**.
6. Aprobar el job desde **GitHub Environments → production** (si la regla de aprobación está habilitada).
7. Comprobar que Railway termina en `SUCCESS` y que `/api/health` devuelve `{"status":"ok","version":"X.Y.Z"}`.

GitHub Environment `production` contiene el secret `RAILWAY_TOKEN` y las variables `RAILWAY_PROJECT_ID`, `RAILWAY_ENVIRONMENT_ID`, `RAILWAY_SERVICE_ID` y `PRODUCTION_URL` (obligatoriamente URL **HTTPS** completa, sin `/api/health`). El token de Railway debe tener acceso limitado al environment de producción.

### Rollback

El workflow `Promote` acepta `workflow_dispatch` y el input `tag` para reutilizar una imagen existente. Seleccionar **Use workflow from** un **tag que ya contenga el workflow**, como `v1.0.1`, e ingresar como input la versión anterior a desplegar (por ejemplo `v1.0.0`). Validar el digest y solicitar aprobación antes de ejecutarlo.

Un rollback **no** deshace cambios de base de datos; cualquier modificación futura del esquema debe tener un plan de migración compatible.

## Bootstrap del primer administrador de producción

El script `scripts/bootstrap-admin.js` es idempotente por email, solo se ejecuta con `NODE_ENV=production` y crea un usuario con rol `ADMIN` y contraseña hasheada. No se ejecuta automáticamente ni usa el usuario de prueba local.

Desde una sesión de terminal con Railway CLI autenticada y el proyecto vinculado:

~~~powershell
railway ssh --service api --environment production
~~~

Si `railway` no aparece en PowerShell con la instalación actual de NVM, puede ejecutarse el JS de la CLI directamente:

~~~powershell
$prefix = (npm config get prefix).Trim()
$railwayJs = Join-Path $prefix 'node_modules\@railway\cli\bin\railway.js'
node $railwayJs ssh --service api --environment production
~~~

**Dentro del contenedor**, en una sesión Bash:

~~~bash
export ADMIN_NAME="Administrador"
export ADMIN_EMAIL="admin@example.com"  # reemplazar por correo real
read -r -s -p "Contraseña ADMIN: " ADMIN_PASSWORD
echo
export ADMIN_PASSWORD
npm run db:bootstrap-admin
unset ADMIN_PASSWORD ADMIN_EMAIL ADMIN_NAME
~~~

Nunca imprimir ni compartir `ADMIN_PASSWORD`. Si el email ya existe, el script informa que no realizó cambios. La creación inicial de usuarios debe hacerse antes de usar los endpoints ADMIN; no ejecutar el script `scripts/create-test-user.js` en producción.

## Estructura relevante

~~~text
hospital-api/
├── .github/workflows/{ci,release,promote}.yml
├── .env.example
├── Dockerfile
├── docker-compose.yaml
├── docs/openapi.yaml
├── docs/postman/
├── scripts/{db-sync,db-seed,bootstrap-admin}.js
├── src/{app,server}.js
├── src/{config,models,controllers,routes,dtos,middlewares,utils}/
├── test/integration.test.js
└── README.MD
~~~

## Comprobaciones y problemas frecuentes

| Situación | Revisión |
| --- | --- |
| PostgreSQL local rechaza la contraseña | `DB_PORT=5433`, credenciales del contenedor y persistencia del volumen |
| `hospital_test` no existe | Crear la base de pruebas antes de ejecutar `npm test` |
| Railway falla en pre-deploy | Referencias `DB_*`, estado privado de Postgres y logs de `db:sync:prod` |
| API devuelve 502 / healthcheck falla | `PORT=8080`, Target Port, DB, logs de `api` |
| Smoke test indica que `PRODUCTION_URL` no usa HTTPS | Configurar `https://...up.railway.app` completo en GitHub Environment |
| Refresh después de logout → 401 | Comportamiento esperado; cookie revocada o eliminada |
| Postman devuelve 404 y `curl` devuelve 401 | Verificar método POST y URL efectiva en Postman Console |
| `railway.cmd` no se encuentra con NVM | Ejecutar Railway CLI desde `node $railwayJs`; revisar instalación y PATH |

Validar la especificación OpenAPI antes de publicar una modificación:

~~~powershell
npx @redocly/cli lint docs/openapi.yaml
~~~

## Alcance educativo y evolución

El proyecto evolucionó desde usuarios y hashing de contraseñas (Clase 7), pasando por entidades hospitalarias, roles y tests de integración (Clase 8), hasta Refresh Tokens, CI/CD y despliegue controlado (Clase 9 y prácticas posteriores). El nombre del recurso utilizado es **Appointments**.

No utilizar este proyecto con información real de pacientes sin una evaluación de seguridad, privacidad, cumplimiento y operaciones acorde al entorno de destino.
