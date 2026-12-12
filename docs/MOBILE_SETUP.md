# Ambiente local e primeiro acesso

Utilize dados sintéticos. O exemplo abaixo supõe um terminal Bash na raiz, Node.js 22 ou 24, npm, OpenSSL, PostgreSQL 16 ou 17, Flutter 3.38.9 com Dart 3.10.8 e JDK 21. O CI usa Node 22. A validação local ocorreu com Node 24, Prisma 6.19.3 e PostgreSQL 17.

## Banco e servidor

Para um PostgreSQL local descartável, a partir da raiz, `docker compose up -d postgres` inicia apenas o banco previsto no projeto. Outra opção é criar previamente uma base local isolada chamada `petrecord` com um usuário do mesmo nome e adaptar `DATABASE_URL` no ambiente privado. Não use uma base de produção. Os comandos abaixo preservam arquivos `.env` existentes.

```bash
cd backend
npm ci
if [ ! -e .env ]; then
  umask 077
  cp .env.example .env
  node -e 'const fs=require("fs"), c=require("crypto"); fs.writeFileSync(".env", fs.readFileSync(".env","utf8").replace(/^JWT_SECRET=$/m,"JWT_SECRET="+c.randomBytes(32).toString("hex")).replace(/^MFA_ENCRYPTION_KEY=$/m,"MFA_ENCRYPTION_KEY="+c.randomBytes(32).toString("base64")))'
fi
npx prisma validate
npx prisma generate
npx prisma migrate deploy
npm run build
node --env-file=.env dist/main.js
```

Confirme `curl -fsS http://127.0.0.1:3000/api/health` em outro terminal. O Prisma carrega o arquivo de ambiente. O processo Node recebe o arquivo explicitamente. Para uma base existente, preserve um backup, confira `npx prisma migrate status` e aplique as migrações em uma cópia antes da mudança planejada. A comparação `prisma migrate diff` deve ficar vazia após a aplicação.

| Configuração | Uso |
| --- | --- |
| `HOST`, `PORT`, `NODE_ENV` | Desenvolvimento local em loopback, porta 3000. Fora do computador local use configuração segura de servidor, com TLS na entrada |
| `DATABASE_URL` | PostgreSQL exclusivo do ambiente |
| `JWT_SECRET`, `MFA_ENCRYPTION_KEY`, `MFA_ISSUER` | Segredo aleatório do JWT, chave separada de 32 bytes em Base64 e emissor TOTP. Não trocar uma chave de dados existentes sem plano de migração |
| `APP_PUBLIC_URL`, `CORS_ORIGINS` | Página de confirmação e recuperação de conta, origens web autorizadas |
| `EMAIL_PROVIDER_API_URL`, `EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM` | Provedor de e-mail e remetente. Sem provedor, desenvolvimento e teste usam o fluxo sintético |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_FORCE_PATH_STYLE` | Bucket privado e parâmetros do provedor de objetos |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Credenciais exclusivas do servidor, ou identidade da infraestrutura |

## Aplicativo

```bash
cd mobile-app
flutter doctor -v
flutter pub get --enforce-lockfile
flutter analyze --no-pub
flutter test --no-pub
flutter devices
flutter run
```

O padrão de desenvolvimento é `10.0.2.2:3000` no emulador Android e `localhost:3000` no simulador iOS. O APK entregue usa a conexão USB de [Android](BUILD_ANDROID.md). Para servidor remoto, o [guia da API](API_INTEGRATION.md) detalha a configuração. No macOS use o [guia de iOS](BUILD_IOS.md).

Crie uma conta de teste com senha de pelo menos 12 caracteres, maiúscula, minúscula, número e símbolo. Na central de segurança, solicite a verificação. Em debug local, a confirmação simulada é identificada e exige ação do usuário. No ambiente real é necessário concluir o fluxo por e-mail. O responsável cadastra o animal e pode gerar um QR temporário. Somente um perfil com verificação profissional aprovada pelo processo responsável tem acesso ao fluxo veterinário. Não existe autopromoção no aplicativo.

## Testes com PostgreSQL

Use uma base separada, vazia, em loopback, chamada `uph_test`. Apenas em um ambiente de testes com usuário local autorizado, a partir de `backend`, com Flutter preparado e a porta 3301 livre, execute os comandos abaixo. O endereço não pode conter parâmetros. As credenciais ilustradas correspondem ao banco local do projeto.

```bash
export NODE_ENV=test
export DATABASE_URL=postgresql://petrecord:petrecord@127.0.0.1:5432/uph_test
export JWT_SECRET="$(openssl rand -hex 32)"
npx prisma migrate deploy
npm run build
npm test
npm run test:e2e
bash test/mobile-live.sh
```

O último teste cria um profissional sintético no banco de teste e inicia a API apenas em loopback. O Flutter usa HTTP real. A memória de credenciais do aparelho é substituída pelo armazenamento de teste. O processo do servidor é encerrado ao sair. As linhas sintéticas permanecem na base isolada.
