# UPHR Preview no iPhone

Cliente React Native em TypeScript para testar o Universal Pet Health Record no Expo Go, usando o SDK 58. O servidor NestJS e o PostgreSQL estão no Railway. Esta pasta não depende de Flutter, Docker, macOS ou Xcode.

**Use apenas dados fictícios.** Este é um cliente de homologação. A API opera pela internet. Durante o teste com o Expo Go, o computador precisa continuar ligado e com o terminal do Expo aberto para servir o aplicativo. O iPhone não precisa de cabo USB. O QR de inicialização do Expo e o QR de autorização de prontuário têm funções diferentes.

## 1. Preparar o computador e o iPhone

- Instale [Git](https://git-scm.com/downloads) e [Node.js 24 LTS](https://nodejs.org/), versão 24.3 ou posterior da linha 24, com npm. O ambiente de validação usou Node 24.24.0.
- No iPhone, instale ou atualize o [Expo Go na App Store](https://apps.apple.com/br/app/expo-go/id982107779) para uma versão compatível com o SDK 58.
- No Safari do iPhone, abra o [teste do servidor](https://backend-staging-3cd4d1af.up.railway.app/api/health). A resposta deve conter `"status":"ok"`. Esse teste verifica a disponibilidade da API. O aplicativo também depende do servidor de desenvolvimento no PC.

## 2. Baixar a branch e iniciar

No Windows, abra o **Prompt de Comando** (cmd). No Linux, abra o **Terminal**. Execute uma linha por vez, em uma pasta na qual ainda não exista `uphr-preview`. O clone separado preserva seu projeto atual.

```sh
node --version
npm --version
git clone --single-branch --branch feature/expo-ios-preview https://github.com/assumcaonerd/universal-pet-health-record.git uphr-preview
cd uphr-preview/mobile-expo
npm ci
npx expo start --tunnel
```

Se usar o PowerShell e o Windows bloquear scripts `.ps1`, as formas equivalentes são `npm.cmd ci` e `npx.cmd expo start --tunnel`. Não é preciso alterar a política de segurança do Windows.

Na primeira execução, a CLI pode solicitar login no Expo. Nesse caso, encerre o processo com Ctrl+C, execute `npx expo login` com a conta do Expo e reinicie `npx expo start --tunnel`. Este login é separado da conta do prontuário. A CLI do SDK 58 usa a porta 8081 para o túnel padrão.

## 3. Abrir o aplicativo

1. Aguarde o terminal exibir o QR Code. Se aparecer um cliente de desenvolvimento, pressione `s` para escolher **Expo Go**.
2. Abra a **Câmera do iPhone** e aponte para o QR do terminal. Toque no aviso para abrir no Expo Go.
3. Aguarde a tela **Prontuário animal**. Toque em **Criar conta** para cadastrar uma identidade fictícia. Use uma senha inédita de 12 ou mais caracteres com maiúscula, minúscula, número e símbolo. Uma conta com MFA precisa do código de seis dígitos na tela de login.
4. Deixe o terminal aberto. Para encerrar o teste, saia da conta no app e use Ctrl+C no PC. O endereço do túnel dá acesso ao servidor de desenvolvimento. Não publique o QR do terminal.

Para abrir em outro dia, no diretório que contém o clone, execute `cd uphr-preview/mobile-expo` e `npx expo start --tunnel`. Para atualizar o código com o terminal do Expo parado, use `git pull --ff-only` e `npm ci` nessa pasta.

### Se o túnel não abrir

- Se a porta 8081 estiver ocupada por outra sessão Expo, encerre essa sessão com Ctrl+C no terminal correspondente. Para refazer o cache, rode `npx expo start --tunnel --clear`.
- Na mesma rede Wi-Fi, `npx expo start --go --lan` oferece uma conexão local ao PC. Autorize o acesso do Expo Go à rede local no iPhone. O endereço da API continua sendo o HTTPS do Railway.
- O SDK também oferece `npx expo start --tunnel ngrok` quando o serviço padrão falha. Essa alternativa depende de outro serviço de túnel e pode solicitar a instalação de `@expo/ngrok`. Nenhum serviço adicional é necessário para o caminho padrão.
- Se o Expo Go indicar incompatibilidade de SDK, confira a versão na [página oficial](https://expo.dev/go) e atualize o aplicativo da App Store. A instalação do Expo Go usa as permissões do próprio Expo Go. Os textos em português de `app.json` valem para um binário próprio.
- Falhas de fontes ou ícones podem indicar que a rede bloqueou o acesso da CLI ao serviço de configuração do Expo. O pacote iOS inclui a fonte Ionicons.

## 4. Procedimento de homologação

| Perfil | Como testar | Resultado esperado |
| --- | --- | --- |
| Tutor | Cadastre um pet fictício com chip `000000000000007`. Edite a pelagem e reabra o prontuário. | O chip mantém os 15 dígitos e a edição é recuperada do servidor. |
| Tutor | Registre uma alergia fictícia com risco de vida e alterne entre as seções. | O aviso permanece acima de todas as seções. |
| Conta | Em **Conta**, solicite a verificação. Cole o código ou o link do e-mail recebido e confirme. | A API valida o código de uso único. O app nunca abre o endereço recebido. |
| Tutor verificado | Em **Anexos**, selecione uma foto ou um documento de teste. Abra o anexo depois do envio. | A foto é convertida para JPEG. O exame pode ser JPEG, PNG ou PDF. Limites de 5 MB por foto e 50 MB por documento. |
| Tutor verificado | Abra **Compartilhar**, escolha leitura, 15 minutos e um uso. Apresente o QR ao profissional. | Um código opaco, copiável, é exibido apenas na emissão. |
| Veterinário verificado | Toque em **Ler código do tutor**. Use a câmera dentro do app ou cole o código e informe o chip completo. | A leitura libera o histórico sem formulários de gravação. A consulta é vinculada ao primeiro profissional. |
| Tutor verificado | Revogue a autorização aberta. | O servidor passa a recusar novas operações. O cliente confere o status a cada 25 segundos e ao voltar ao primeiro plano. |
| Veterinário verificado | Com uma nova autorização de gravação e quatro usos, registre consulta, emenda de sua autoria, vacina e prescrição. | Cada gravação usa uma permissão. O quarto registro encerra a sessão clínica. Uma repetição idêntica usa o mesmo UUID. |
| Tutor | Reabra o prontuário. Verifique versões, vacina e prescrição. Registre uma dose administrada ou não administrada. | Cada horário previsto tem um registro de adesão. Repetir o horário atualiza o registro. |
| Tutor | Toque em **Exportar PDF** e confira o destinatário na folha de compartilhamento do iOS. | O resumo inclui a lista de anexos, sem links assinados, JWT ou códigos de autorização. |

Para testar os dois perfis simultaneamente, use duas contas e dois aparelhos. Com apenas um iPhone, copie o código antes de sair da conta de tutor e entre na conta profissional dentro do prazo. O código copiado permanece na área de transferência do sistema. Substitua-o ao terminar. O fluxo profissional deste cliente exige a conferência dos 15 dígitos. Para um animal sem chip, o tutor precisa completar esse campo antes do teste.

### Limites do ambiente

O Railway não tinha provedor de e-mail configurado na validação. A solicitação de confirmação e o alerta de login em um novo contexto podem resultar em HTTP 503. Isso impede que uma conta nova complete sozinha os fluxos que exigem verificação. Para testar compartilhamento, envio e download de documentos e gravações, são necessárias contas de homologação com e-mail confirmado e, para o acesso profissional, perfil `VERIFIED` aprovado pelo servidor. O cliente não promove usuários, não simula confirmação e não exibe tokens de desenvolvimento.

A leitura consome um uso por abertura. O último uso continua visível até o encerramento, expiração ou revogação. A gravação permite uma abertura e desconta um uso por operação confirmada. Se uma gravação perder a resposta, use **Repetir envio com segurança** no mesmo formulário. Se a sessão for encerrada, confira o histórico antes de criar outro registro. O PDF e os arquivos que o usuário salvar ou compartilhar fora do app não podem ser recolhidos pela revogação.

## 5. Configuração e verificação técnica

O endereço efetivo é `https://backend-staging-3cd4d1af.up.railway.app/api`. O valor padrão `https://railway.app` é tratado como atalho para essa instância. O domínio genérico não recebe credenciais. O cliente normaliza o sufixo `/api` uma única vez e associa a sessão ao endereço usado.

A configuração já funciona sem um arquivo local. Para usar outro backend autorizado, copie `.env.example` para `.env.local` com `copy .env.example .env.local` no Windows ou `cp .env.example .env.local` no Linux. Edite `EXPO_PUBLIC_API_URL` com a URL HTTPS e reinicie o Expo. Variáveis `EXPO_PUBLIC_*` ficam visíveis no pacote. Nunca inclua credenciais nelas.

- JWT e refresh token ficam no Expo SecureStore. A renovação é compartilhada entre chamadas concorrentes e há no máximo uma repetição por 401. Um 403 não renova a sessão.
- O código do prontuário fica em memória durante a consulta. As operações usam o JWT no cabeçalho e o código no corpo. A emenda usa PATCH com versão esperada. A revogação usa DELETE pelo identificador público da autorização.
- O envio solicita uma URL temporária, envia os bytes ao bucket sem JWT e registra os metadados após sucesso. O cliente compara assinatura do formato, tamanho e hash quando disponibilizado. A API do profissional não fornece o hash no download. O visualizador usa uma cópia temporária no cache.
- O cliente requer internet. O funcionamento offline do Flutter pertence ao projeto separado em `mobile-app/`.

Dentro de `mobile-expo/`, execute os comandos de validação.

```sh
npm install
npx tsc --noEmit
npm test
npx expo-doctor
npx expo install --check
npx expo export --platform ios
```

O último comando gera o pacote JavaScript e os recursos do iOS. Um teste em aparelho físico ainda é necessário para câmera, permissões, armazenamento seguro, abertura de arquivos, área de transferência, geração e compartilhamento do PDF e conectividade do túnel. Não há IPA nem publicação na App Store nesta entrega.
