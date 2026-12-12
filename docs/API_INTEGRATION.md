# Contrato entre o aplicativo e o servidor

`API_BASE_URL` é uma definição de compilação. `ApiConfig` conserva um caminho intermediário e normaliza o sufixo `/api`. A troca de destino exige nova compilação. Para um ambiente autorizado, defina `API_BASE_URL` no terminal com o endereço HTTPS real, sem senha, parâmetros, fragmento ou token. Em `mobile-app` execute os comandos abaixo.

```bash
python3 tool/validate_api.py
flutter run --dart-define="API_BASE_URL=$API_BASE_URL"
```

Em debug, HTTP fica restrito a loopback e ao alias do emulador Android. O cliente recusa redirecionamento da API. Timeout padrão de 18 segundos. O servidor publica a lista de rotas em `/api/docs` e `/api/openapi.json`. O [inventário exportado](api-specs/openapi.yaml) reflete essa geração. Os DTOs em `backend/src` são a referência para validações não descritas pelo Swagger.

## Rotas principais

Os caminhos da tabela são relativos a `/api`. Envie o JWT como `Authorization: Bearer <JWT>`. O campo `accessToken` dentro do corpo clínico é o código de compartilhamento. Na resposta de login o campo homônimo é o JWT de sessão.

| Método e caminho | Regra ou finalidade |
| --- | --- |
| POST `/auth/register`, `/auth/login` | Conta, sessão e MFA quando habilitado |
| POST `/auth/refresh`, `/auth/logout` | Recebem `refreshToken`. A renovação rotaciona o segredo e o logout revoga a sessão |
| GET `/account/security`, GET ou PUT `/professionals/me` | Situação da conta e perfil. Alteração de credenciais profissionais exige nova verificação |
| GET ou POST `/pets`, GET, PATCH ou DELETE `/pets/:id` | Acesso do proprietário. O histórico protegido impede exclusão destrutiva |
| GET `/pets/reminder-sources` | Dados mínimos das doses, vacinas e retornos dos próprios animais |
| GET ou POST `/access-grants/pets/:petId` | Listar ou emitir. `level` READ ou WRITE, `expiresInMinutes` de 1 a 60, `maxUses` de 1 a 20. Padrão READ, 15 minutos, um uso |
| DELETE `/access-grants/:grantId` | Revogar, inclusive uma leitura ainda aberta |
| POST `/access-grants/resolve` | `accessToken` opaco, opcionalmente `microchip` com 15 dígitos. Retorna `grant`, `pet` e `organizations` |
| POST `/access-grants/status` | Revalidar a autorização aberta sem receber o prontuário novamente |
| POST `/access-grants/attachments/:id` | Abrir anexo autorizado do mesmo animal |
| GET ou POST `/pets/:petId/medical-records` | Leitura do proprietário ou gravação profissional com `type`, `occurredAt` e exame opcional |
| PATCH `/medical-records/:id/amend` | Autor, `expectedVersion`, `reason` e campos alterados. Preserva as versões anteriores |
| GET ou POST `/pets/:petId/vaccinations` | `vaccineName`, `dateAdministered` e opcionais `manufacturer`, `batchNumber`, `nextDueDate` |
| GET ou POST `/pets/:petId/prescriptions` | `medication`, `dosage`, `frequency`, via `administrationRoute` e período quando indicado |
| GET ou POST `/pets/:petId/prescriptions/:id/adherence` | Adesão por prescrição e horário. Estados TAKEN e SKIPPED |
| GET ou POST `/pets/:petId/allergies` | Alergias do proprietário. Desativação preserva histórico |
| POST `/sync/push`, GET `/sync/pull` | Eventos identificados e leitura por cursor |

## Compartilhamento e consumo

O QR contém somente o código opaco de 43 caracteres. Ao sair da tela, o código original não é recuperável da lista. O cliente profissional lê ou digita o código. A rota antiga com segredo na URL foi substituída por POST autenticado. A conferência de chip não expõe cadastro de terceiros.

- READ consome um uso por abertura bem-sucedida. O último uso mantém a consulta aberta até expirar, ser revogada ou o usuário sair. O código fica vinculado ao primeiro profissional.
- WRITE permite uma abertura inicial única sem débito. Cada atendimento, retificação, vacina ou prescrição confirmado consome um uso. O esgotamento encerra a gravação. Sair dessa abertura antes da confirmação pode exigir novo QR.
- A situação é conferida ao voltar ao app e periodicamente a cada 25 segundos. Toda gravação é revalidada no servidor. São permitidos até oito pedidos de download por autorização aberta, com URL válida por até 60 segundos, limitada pelo prazo restante.
- O dono usa `attachments/upload-intent`, envio direto ao bucket e `attachments/register` sob o caminho do animal. Limites de 50 MB para documentos e 5 MB para foto JPEG ou PNG. O link de upload dura 300 segundos e o de download do dono, 120.

Em todas as criações clínicas e emendas, o app envia `clientEventId` UUID e o token. O recibo de reenvio idêntico contém `id` e `duplicate=true`. Identificador repetido com dados divergentes gera 409. Use instantes ISO 8601 UTC. Os campos opcionais de exame incluem `weightKg`, `temperatureC`, `heartRateBpm` e `respiratoryRatePerMin`. Nunca interprete ausência de medida como zero. O servidor rejeita campos extras. Eventos de autenticação 401 permitem uma renovação e uma repetição. Um 403 exige permissão válida. Conflitos 409 requerem conferência. Em falha de rede a interface separa pendência e confirmação.
