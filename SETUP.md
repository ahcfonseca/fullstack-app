# Setup — lição 0

A API usa Express 5, TypeScript e PostgreSQL. Os testes da lição 1 usarão Supertest.

Pré-requisitos: Node.js 24 LTS, npm e Docker Desktop com Compose.

As dependências estão em `api/package-lock.json` e `web/package-lock.json`.
Para reinstalar, execute `npm.cmd ci` em cada pasta.

## Iniciar

Depois de instalar e iniciar o Docker Desktop, na raiz:

```powershell
docker compose up -d
```

Em dois terminais separados, partindo da raiz:

```powershell
cd api
npm.cmd run dev
```

```powershell
cd web
npm.cmd run dev
```

API: http://127.0.0.1:3001/health

Frontend: http://127.0.0.1:3000

## Verificar

Antes de executar, preveja a resposta de `/health` e se ela depende do banco.

```powershell
Invoke-RestMethod http://127.0.0.1:3001/health
cd api
npm.cmd run check
```

O script `npm.cmd test` será usado a partir da lição 1, quando `src/app.test.ts`
for criado. Os TODOs e as demais lições permanecem para o exercício.

`api/.env` contém apenas a conexão local e é ignorado pelo Git.
Use `api/.env.example` como modelo caso precise recriá-lo.
