#!/usr/bin/env bash
# Isolated HTTP integration with a generated professional in a local test DB.
set -euo pipefail
cd "$(dirname "$0")/.."
export NODE_ENV=test
export NO_PROXY=localhost,127.0.0.1 no_proxy=localhost,127.0.0.1
unset EMAIL_PROVIDER_API_URL EMAIL_PROVIDER_API_KEY
export UPHR_TEST_VET="$(node -p 'crypto.randomUUID()')@example.org"
export UPHR_TEST_PASS="Synthetic!9$(node -p 'crypto.randomUUID()')"
node <<'JS'
const url = new URL(process.env.DATABASE_URL);
if (url.pathname !== '/uph_test' || !['localhost','127.0.0.1'].includes(url.hostname) || url.search)
  throw Error('Isolated local uph_test required');
const db = new (require('@prisma/client').PrismaClient)();
async function seed() {
  const vet = await db.user.create({data:{
    name:'Conta sintética',email:process.env.UPHR_TEST_VET,emailVerifiedAt:new Date(),
    passwordHash:await require('bcryptjs').hash(process.env.UPHR_TEST_PASS,12)
  }});
  await db.professionalProfile.create({data:{userId:vet.id,licenseNumber:crypto.randomUUID(),
    licenseState:'ES', verificationStatus:'VERIFIED'}});
}
seed().finally(()=>db.$disconnect());
JS
PORT=3301 HOST=127.0.0.1 node dist/main.js >/dev/null &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for i in {1..30}; do
  kill -0 "$server"
  if curl -fs http://127.0.0.1:3301/api/health >/dev/null; then break; fi
  sleep 1
done
kill -0 "$server"
cd ../mobile-app
flutter test --no-pub -r expanded test/api_live.dart
