# Universal Pet Health Record

## Relatório de implementação e validação de 12/12/2026

**Versão de desenvolvimento 0.1.0+1.** Há um APK Android instalável para testes locais. A comunicação do cliente Flutter com NestJS e PostgreSQL foi comprovada por HTTP. A instalação em telefone, o uso da câmera, a entrega de notificações e a compilação iOS ainda não foram validados. O uso clínico em produção permanece pendente.

| Verificação local | Passaram | Falharam |
| --- | ---: | ---: |
| Backend, testes unitários | 16 | 0 |
| Backend, testes E2E | 18 | 0 |
| Flutter, testes padrão | 24 | 0 |
| Flutter com API e PostgreSQL por HTTP | 1 | 0 |
| **Total final** | **59** | **0** |

A contagem inclui cada caso uma única vez. Repetições no CI, verificações adicionais de build e ensaios de migração, PDF e armazenamento estão separados. Os 35 cenários funcionais têm cobertura em níveis diferentes. O quadro de aceite registra os limites de cada validação.

## Versão e escopo

- [Pull Request nº 4](https://github.com/assumcaonerd/universal-pet-health-record/pull/4), da branch `feature/mobile-clinical-integration` para `main`, sem merge automático.
- Origem `b2c5be2f8a8c78e0316acf122681935c5bcbe21f`. A cópia inicial estava limpa, sem mudanças locais de terceiros. Nenhuma outra branch de desenvolvimento foi incorporada.
- Revisão do código compilado no GitHub `684b22bce2a52ad59d164102e566aef45ae40994`. A árvore de `mobile-app` é `357998916ea16c6f5c99c0bd3547680103646a67`. O conteúdo foi comparado com o código local usado no build.
- A revisão final inclui ajustes de ambiente e documentação. Nenhuma operação em produção, banco do usuário, loja ou serviço pago.

## Diagnóstico de partida

O projeto tinha uma API modular, telas Flutter do responsável, autenticação, MFA, alergias, anexos, autorizações, sincronização e adesão. Faltavam alvos nativos, lockfiles e a experiência profissional integrada. O APK de referência falhou por ausência da estrutura Gradle válida. A análise Flutter original passou. Antes das mudanças passaram 16 testes unitários do backend, 2 E2E e 10 Flutter.

A leitura anterior de uma autorização podia consumir o uso necessário para a gravação. O fluxo público por URL expunha o código. O cache legado não separava adequadamente titulares. O histórico físico do banco e o esquema Prisma divergiam. A documentação continha um destino fictício, rotas vazias e afirmações de segurança ainda não demonstradas.

## Entrega funcional

| Frente | Implementação e evidência |
| --- | --- |
| Responsável | Cadastro e edição com microchip textual, sexo, pelagem e condições crônicas. Fotos, anexos, alergias e consulta do histórico. Controle de acesso, PDF e lembretes |
| Profissional | Perfil verificado, escopo limitado, conferência de chip, QR ou código manual, consultas, medidas veterinárias, retificações justificadas, vacinas e prescrições com via |
| Acesso temporário | READ desconta uma abertura. WRITE preserva o primeiro uso para a gravação. Uma abertura READ no último uso ainda pode ser revogada. O vínculo inclui profissional, autorização e animal |
| Concorrência | Bloqueio de linha no PostgreSQL e chave transacional por autor e operação. Falha reverte consumo. Disputas e reenvios foram testados com conexão real ao banco |
| Continuidade | JWT ligado à sessão, renovação única em chamadas simultâneas, credenciais protegidas, armazenamento por conta e rascunhos identificados. Sem reenvio clínico silencioso |
| Integrações mantidas | MFA, código de recuperação, QR do responsável, upload direto, registro de adesão, versões clínicas, estados dos lembretes e resolução de conflitos |
| Exposição mínima | Código em corpo de POST autenticado, controle de anexos e URLs curtas. O profissional não exporta o PDF do responsável. O servidor continua realizando a autorização |

**Compatibilidade.** Clientes que usavam a resolução pública precisam adotar POST autenticado. JWT legado sem vínculo de sessão pode exigir novo login. Cópias locais antigas sem titular comprovado não são reutilizadas. Dados persistidos no servidor são mantidos. O profissional precisa de verificação externa ao app. A aprovação de identidade não é simulada em produção.

## Dependências e banco

Flutter 3.38.9, Dart 3.10.8, Java 21, Gradle 8.14, Android Gradle Plugin 8.11.1 e Kotlin 2.2.20. Node 24 local, Node 22 no contêiner e no CI. NestJS 11, Prisma 6.19.3 e PostgreSQL 17 na prova de integração. Alterações de dependências do aplicativo abaixo. As versões exatas estão em `pubspec.lock` e `package-lock.json`.

- Localização Flutter, `mobile_scanner` 7.5.1, `connectivity_plus` 6.1.5 e `flutter_timezone` 5.1.1.
- `pdf` 3.12.0, `printing` 5.14.3, `image` 4.8.0 e fontes Liberation Sans com licença. O teste de PDF identificou incompatibilidade de `image` 4.11.0 com a versão de `archive` aceita pelo gerador de PDF. A versão compatível foi fixada.
- Bibliotecas de desugaring Android 2.1.5. Backend passa a usar instalação reprodutível por `npm ci`. Nenhum SDK, chave de assinatura ou binário APK integra o histórico.

| Migração | Alteração |
| --- | --- |
| `20261212190000_clinical_access` | Campos opcionais em animal, atendimento, versão e prescrição. Indicador de foto, vínculo temporário, downloads, recibos `ClinicalOperation` e índices |
| `20261212191000_align_legacy_schema` | Recompõe `MedicalRecord.updatedAt` a partir de `createdAt` nos registros sem valor e acrescenta o status do vínculo ausente com padrão pendente |
| `20261212192000_align_legacy_indexes` | Alinha os índices de proprietário e versão dos eventos de sincronização |

As 14 migrações foram aplicadas do zero. Em outro banco, foram aplicadas as 11 anteriores, inseridos um proprietário, um animal, um atendimento e sua versão sintéticos e depois as três novas migrações. A consulta preservou o diagnóstico e a versão. Os novos parâmetros ficaram ausentes quando desconhecidos. As duas comparações com `prisma migrate diff` terminaram sem diferença. Não houve reset ou acesso a dados clínicos reais.

## Compilação e instalação

| Campo | APK local entregue |
| --- | --- |
| Arquivo | `UPHR-0.1.0-debug.apk` |
| Saída de compilação | `mobile-app/build/app/outputs/flutter-apk/app-debug.apk` |
| Identificador provisório | `br.com.capixabatechlabs.universal_pet_health_record` |
| Versão e plataforma | 0.1.0, código 1, mínimo API 24, alvo API 36 |
| Arquiteturas | arm64-v8a, armeabi-v7a e x86_64 |
| Tamanho | 202.633.299 bytes, aproximadamente 193,25 MiB |
| SHA-256 local | `ae08a6234ec09eaae4eb2f4ae4dd968cb70fbc025e16b748851cbffc8411bcf7` |
| Destino | `http://127.0.0.1:3000/api`, com redirecionamento USB |
| Verificação | ZIP íntegro, assinatura Android Debug v2 válida, manifesto conferido, backup desativado e destino da API encontrado no binário |

O arquivo local acompanha a entrega privada na conversa. No PR, use a execução de Actions indicada a seguir para baixar o build do CI quando disponível. Os dois arquivos são compilados separadamente. Compare cada hash com o respectivo artefato.

1. Inicie PostgreSQL e a API segundo o guia de ambiente. A partir de `backend`, configure o arquivo de ambiente privado, rode `npm ci`, `npx prisma generate`, `npx prisma migrate deploy`, `npm run build` e `node --env-file=.env dist/main.js`.
2. No Android de teste, conecte o USB ao computador autorizado, habilite a depuração e confirme `adb devices`. Execute `adb reverse tcp:3000 tcp:3000` e `adb install -r UPHR-0.1.0-debug.apk` no diretório do download.
3. Para outra compilação, em `mobile-app` rode `flutter pub get --enforce-lockfile`, `flutter analyze --no-pub` e `flutter test --no-pub`. No emulador use `flutter run`. Para um destino externo exporte `API_BASE_URL` com a URL HTTPS autorizada, valide com `python3 tool/validate_api.py` e rode `flutter build apk --debug --dart-define="API_BASE_URL=$API_BASE_URL"`.

**iOS.** Alvo mínimo 13 e ID provisório `br.com.capixabatechlabs.universalPetHealthRecord`. O workspace, o Podfile, os arquivos de configuração e as permissões foram preparados. A estrutura de XML, plist e recursos JSON foi verificada. Compilar no Xcode, instalar em iPhone e validar serviços Apple continuam bloqueados pelo ambiente Linux.

## Integração contínua

**Aprovado.** A [execução 49017422768](https://github.com/assumcaonerd/universal-pet-health-record/actions/runs/49017422768) do PR nº 4 sobre a revisão `684b22b` concluiu instalação, validação do Prisma, migrações, testes do servidor, build Docker, análise do Flutter, testes integrados e compilação Android. O GitHub verificou e arquivou o APK, com o manifesto, o hash do binário e o identificador da revisão de teste.

[Baixar o pacote Android do CI](https://github.com/assumcaonerd/universal-pet-health-record/actions/runs/49017422768/artifacts/16634579545). O GitHub informa validade até 26/12/2026. O arquivo ZIP tem 94.191.653 bytes. O SHA-256 do ZIP é `eb21ac72859cba2f07083f9640e0500deae7df24830eaf01797a2ff40d0ffeca`. O APK local é um arquivo distinto, com o resumo indicado na tabela.

O workflow tem permissão de leitura do repositório e aceita URL HTTPS na execução manual. O botão de execução manual depende da presença desse gatilho na branch padrão. A entrega não fez merge. Validação de sintaxe e 24 casos da regra de endereço foram executados localmente, em modo comum e simulando as variáveis do Xcode.

## Verificações complementares

- `flutter pub get --enforce-lockfile`, `flutter analyze --no-pub` e `flutter test --no-pub` concluídos. Análise sem apontamentos. Validação e geração do Prisma, compilação NestJS e testes aprovados.
- A prova de PDF produziu seis páginas A4. A extração local confirmou as três ocorrências do diagnóstico, 1.167 repetições de texto acentuado, ausência da URL privada de teste e blocos dentro das margens físicas das páginas.
- Em um ensaio separado, o cliente Flutter enviou um PDF e uma imagem a um simulador local S3. O backend leu o objeto e validou sua integridade. O cliente recuperou a imagem com os mesmos bytes. O teste E14 da suíte usa uma substituição controlada da verificação de armazenamento. Um provedor externo real ainda precisa ser homologado.
- Erros intermediários corrigidos incluíram o projeto Android ausente, a divergência de esquema, a dependência de PDF e o charset da resposta simulada do formulário. Resultados de tentativas anteriores não foram somados aos totais finais.
- O terminal não tinha credenciais para enviar via Git. Após autorização de publicação, os commits foram enviados pelo acesso GitHub conectado. As árvores dos arquivos foram verificadas por hash. O APK e os dados de teste não foram incluídos.

## Resultados individuais dos 59 testes locais

### Backend, testes unitários

| ID | Caso | Resultado |
| --- | --- | --- |
| U01 | Cadastro de proprietário e emissão de sessão | Aprovado |
| U02 | Recusa de credenciais incorretas | Aprovado |
| U03 | Exigência de TOTP com MFA | Aprovado |
| U04 | Aceitação de TOTP válido | Aprovado |
| U05 | Uso único do código de recuperação | Aprovado |
| U06 | Rejeição de versão antiga do animal | Aprovado |
| U07 | Bloqueio de outro proprietário | Aprovado |
| U08 | Paginação estável dos eventos | Aprovado |
| U09 | Recusa de gravação por profissional não verificado | Aprovado |
| U10 | Recusa de emenda por profissional diferente do autor | Aprovado |
| U11 | E-mail verificado aceito | Aprovado |
| U12 | E-mail sem confirmação bloqueado | Aprovado |
| U13 | Estado de saúde da API | Aprovado |
| U14 | Mudança de vínculo exige administrador | Aprovado |
| U15 | Proteção e recuperação do segredo TOTP | Aprovado |
| U16 | Vetor de referência RFC 6238 com seis dígitos | Aprovado |

### Backend, integração e fronteiras HTTP

| ID | Caso | Resultado |
| --- | --- | --- |
| E01 | Preserva zeros do chip e restringe o cadastro ao dono | Aprovado |
| E02 | Rejeita profissional sem verificação e chip divergente sem gastar | Aprovado |
| E03 | READ entrega uma única consulta sem proprietário ou hash e não escreve | Aprovado |
| E04 | Mantém a consulta READ já aberta revogável depois do último uso | Aprovado |
| E05 | Atualiza fontes de lembretes apenas do dono, sem observações clínicas | Aprovado |
| E06 | WRITE unitário abre uma vez e permite uma única gravação idempotente | Aprovado |
| E07 | Concorre em PostgreSQL sem exceder o limite | Aprovado |
| E08 | Reenvios simultâneos com o mesmo UUID gravam apenas uma vez | Aprovado |
| E09 | Reverte autorização, versão e gravação se a operação falhar | Aprovado |
| E10 | Rejeita autorização expirada ou revogada e lista apenas as ativas | Aprovado |
| E11 | Preserva versões e rejeita emenda sem versão atual | Aprovado |
| E12 | Valida datas, intervalo, vínculo com clínica e atendimento relacionado | Aprovado |
| E13 | Integra prescrição com via e adesão e permite alergia do dono | Aprovado |
| E14 | Registra anexo com armazenamento controlado e rejeita chave alheia | Aprovado |
| E15 | Isola duplicatas entre contas | Aprovado |
| E16 | Renova uma única vez e bloqueia o JWT após logout | Aprovado |
| E17 | A rota de saúde permanece pública | Aprovado |
| E18 | GET /api/pets sem credencial é recusado | Aprovado |

### Flutter e comunicação com a API

| ID | Caso | Resultado |
| --- | --- | --- |
| F01 | Estado de lembrete concluído sobrevive à serialização | Aprovado |
| F02 | Adiamento mantém o horário seguinte | Aprovado |
| F03 | Cópia clínica preserva os dados essenciais | Aprovado |
| F04 | Metadados e vínculo entre anexo e consulta | Aprovado |
| F05 | Restauração da próxima data de vacinação | Aprovado |
| F06 | Leitura do animal recebido da API | Aprovado |
| F07 | Adesão separa doses pontuais e atrasadas | Aprovado |
| F08 | Leitura da prescrição | Aprovado |
| F09 | Identificação da alergia ativa com risco de vida | Aprovado |
| F10 | Histórico de versões da consulta | Aprovado |
| F11 | Normaliza o prefixo e exige HTTPS externo em produção | Aprovado |
| F12 | Dois 401 compartilham uma renovação e repetem apenas uma vez | Aprovado |
| F13 | Renovação recusada encerra a sessão sem loop | Aprovado |
| F14 | Logout durante renovação não restaura credenciais | Aprovado |
| F15 | Erros HTTP, JSON inválido e timeout não propagam dados privados | Aprovado |
| F16 | Chip, QR opaco e token JWT são distintos | Aprovado |
| F17 | Cache, fila e rascunhos são restritos à conta original | Aprovado |
| F18 | Queda e recuperação preservam a mesma operação e removem apenas depois da confirmação | Aprovado |
| F19 | Sem valores humanos automáticos, números, limites e datas coerentes | Aprovado |
| F20 | O lembrete da dose não é antecipado e não extrapola o término | Aprovado |
| F21 | Atualiza e cancela lembretes sem substituir o histórico offline | Aprovado |
| F22 | Logout concorrente com rotação não restaura a conta | Aprovado |
| F23 | PDF local A4 multipágina preserva texto clínico e exclui credenciais | Aprovado |
| F24 | Formulário de prescrição em tela estreita não cria dose automaticamente | Aprovado |
| L01 | Cliente Flutter com API real e PostgreSQL, cadastro, acesso, gravação, reenvio, versão, vacina, prescrição e leitura pelo responsável | Aprovado |

## Cobertura dos 35 cenários solicitados

| Nº | Cenário | Evidência e limites |
| ---: | --- | --- |
| 1 | Autenticação | U01 a U05, E18, L01 |
| 2 | Renovação de sessão | F12, E16 |
| 3 | Sessão expirada | F13, E16 |
| 4 | Cadastro de animais | L01 e E01 |
| 5 | Consulta de animais | E01, E18 |
| 6 | Cadastro de atendimento veterinário | E06 e L01 |
| 7 | Emenda de atendimento veterinário | E11 e L01 |
| 8 | Cadastro de vacinação | E05 e L01 |
| 9 | Cadastro de prescrição | E13 e L01 |
| 10 | Consulta de alergias | F09, E13. Leitura visual pendente |
| 11 | Cadastro de anexos clínicos | E14 e ensaio local S3 |
| 12 | Autorizações READ | E03 e E04 |
| 13 | Autorizações WRITE | E06 e L01 |
| 14 | Autorizações expiradas | E10 |
| 15 | Autorizações revogadas | E04 e E10 |
| 16 | Autorizações com limite esgotado | E03 e E06 |
| 17 | Autorização WRITE com maxUses=1 | E06 |
| 18 | Consumo duplicado de autorização | E06 e E08 |
| 19 | Requisições simultâneas com a mesma autorização | E07 e E08 |
| 20 | Falha de gravação sem consumo indevido | E09 |
| 21 | Profissional sem verificação | U09 e E02 |
| 22 | Acesso indevido a animal de outro proprietário | U07 e E01 |
| 23 | Busca por microchip | E01, E02 e L01 |
| 24 | Leitura e validação de QR Code | F16 e L01. Câmera pendente |
| 25 | Funcionamento offline | F03 e F17 |
| 26 | Recuperação de conexão | F18. Mudança de rede real pendente |
| 27 | Prevenção de registros duplicados | E06, E08 e F18 |
| 28 | Exportação de PDF | F23 e inspeção de seis páginas |
| 29 | Notificações e lembretes | E05, F20 e F21. Sistema operacional pendente |
| 30 | Adesão medicamentosa | E13 e F07 |
| 31 | Falhas de comunicação com a API | F15 e F18 |
| 32 | Validação de formulários | F19 e F24 |
| 33 | Isolamento de dados entre contas | E15 e F17 |
| 34 | Logout e proteção do cache | E16, F14, F17 e F22 |
| 35 | Compatibilidade com dados antigos | Banco sintético anterior com uma consulta versionada |

## Critérios de aceite

A classificação considera o nível de validação indicado. A aprovação de um contrato ou de uma regra por teste automatizado não equivale ao teste em aparelho físico.

| Nº | Critério | Situação | Evidência ou restrição |
|---:|---|---|---|
| 1 | Auditoria inicial concluída | CONCLUÍDO E VALIDADO | Base b2c5be2 e resultados originais separados dos atuais. |
| 2 | Estrutura nativa Android configurada | CONCLUÍDO E VALIDADO | O Gradle empacotou o aplicativo com manifesto e bibliotecas nativas. |
| 3 | Estrutura nativa iOS configurada | IMPLEMENTADO, MAS NÃO VALIDADO | Arquivos e alvos existem. Falta compilar no Xcode. |
| 4 | Código existente preservado | PARCIALMENTE IMPLEMENTADO | Histórico preservado e suítes anteriores aprovadas. O cliente legado de resolução por GET precisa migrar para POST. |
| 5 | API_BASE_URL configurável | CONCLUÍDO E VALIDADO | URL configurada no build e encontrada no APK. |
| 6 | Prefixo /api preservado | CONCLUÍDO E VALIDADO | F11 e teste HTTP integrado L01. |
| 7 | HTTPS obrigatório em produção | IMPLEMENTADO, MAS NÃO VALIDADO | Restrições em Dart, Gradle, Xcode e CI. Validadores testados. Sem distribuição assinada. |
| 8 | Autenticação JWT preservada | CONCLUÍDO E VALIDADO | E16, E18 e L01. |
| 9 | Refresh token integrado | CONCLUÍDO E VALIDADO | F12, F13, F14 e E16. |
| 10 | Perfis de acesso diferenciados | CONCLUÍDO E VALIDADO | U09, U11, U12, E01, E02 e E03. |
| 11 | Autorizações READ e WRITE respeitadas | CONCLUÍDO E VALIDADO | E03, E04 e E06. |
| 12 | Consumo duplicado de autorização corrigido ou descartado por testes | CONCLUÍDO E VALIDADO | E06 e E08, inclusive um WRITE de uso único. |
| 13 | Controle de concorrência dos Access Grants validado | CONCLUÍDO E VALIDADO | E07, E08 e E09 com PostgreSQL real. |
| 14 | Cadastro de atendimento veterinário funcional | CONCLUÍDO E VALIDADO | E06 e L01 confirmam o registro no servidor. |
| 15 | Emenda de atendimento veterinário funcional | CONCLUÍDO E VALIDADO | E11 e L01 confirmam a versão 2 e a preservação da primeira. |
| 16 | Cadastro de parâmetros vitais funcional | CONCLUÍDO E VALIDADO | E06 e L01 com medidas numéricas e validações no cliente. |
| 17 | Cadastro de vacinação funcional | CONCLUÍDO E VALIDADO | E05 e L01. |
| 18 | Cadastro de prescrição funcional | CONCLUÍDO E VALIDADO | E13 e L01. |
| 19 | Via de administração integrada | CONCLUÍDO E VALIDADO | E13 e L01 conferem a via devolvida ao responsável. |
| 20 | Adesão medicamentosa integrada | CONCLUÍDO E VALIDADO | E13 e F07 cobrem persistência e resumo. Interface nativa pendente. |
| 21 | Integração real com o backend | CONCLUÍDO E VALIDADO | L01, Flutter e NestJS por HTTP com PostgreSQL local. |
| 22 | Atualização automática das telas | PARCIALMENTE IMPLEMENTADO | Atualizações de estado, reconexão e ciclo de vida implementados. Falta percorrer todas as telas em aparelho. |
| 23 | Busca autorizada por microchip | CONCLUÍDO E VALIDADO | E01, E02 e L01, com zeros iniciais e restrição por conta. |
| 24 | Geração de QR Code preservada | IMPLEMENTADO, MAS NÃO VALIDADO | Emissão e geração mantidas. Falta leitura óptica cruzada entre aparelhos. |
| 25 | Leitura funcional de QR Code | PARCIALMENTE IMPLEMENTADO | F16 e L01 validam código e resolução. A câmera ainda não foi exercitada. |
| 26 | Exportação de prontuário em PDF | CONCLUÍDO E VALIDADO | F23, seis páginas A4, acentos, avisos e texto extraído. |
| 27 | Compartilhamento de PDF | IMPLEMENTADO, MAS NÃO VALIDADO | Confirmação e interface de compartilhamento prontas. Falta testar a saída nativa. |
| 28 | Funcionamento offline preservado | CONCLUÍDO E VALIDADO | F03, F17 e F18 com armazenamento de teste. |
| 29 | Armazenamento protegido de rascunhos | IMPLEMENTADO, MAS NÃO VALIDADO | F17 verifica segregação lógica. Falta verificar Keychain e armazenamento Android em hardware. |
| 30 | Sincronização protegida contra duplicidade | CONCLUÍDO E VALIDADO | F18, E06, E08, E15 e L01. |
| 31 | Lembretes e notificações integrados | PARCIALMENTE IMPLEMENTADO | E05, F20 e F21. Permissão, reinício e entrega no sistema ainda precisam de teste. |
| 32 | Dados existentes preservados | PARCIALMENTE IMPLEMENTADO | Registro e versão sintéticos preservados. Dados reais não foram acessados. |
| 33 | Migrações não destrutivas | CONCLUÍDO E VALIDADO | Três migrações aditivas aplicadas em dois bancos isolados, sem diferença residual. |
| 34 | Nenhuma proteção de segurança enfraquecida | PARCIALMENTE IMPLEMENTADO | Controles reforçados, verificações negativas aprovadas. Ausência de regressão em toda a aplicação ainda requer revisão independente. |
| 35 | flutter pub get executado com sucesso | CONCLUÍDO E VALIDADO | Resolução com lockfile concluída. |
| 36 | flutter analyze sem erros | CONCLUÍDO E VALIDADO | Análise final sem erros, avisos ou apontamentos. |
| 37 | flutter test aprovado | CONCLUÍDO E VALIDADO | 24 de 24 testes na suíte padrão. |
| 38 | Backend compilado com sucesso | CONCLUÍDO E VALIDADO | npm run build aprovado. |
| 39 | Testes do backend aprovados | CONCLUÍDO E VALIDADO | 16 de 16 testes unitários. |
| 40 | Testes de integração aprovados | CONCLUÍDO E VALIDADO | 18 E2E e uma prova adicional HTTP com Flutter aprovados. |
| 41 | APK Android gerado com sucesso | CONCLUÍDO E VALIDADO | APK gerado e conferido localmente. |
| 42 | APK disponibilizado para download | CONCLUÍDO E VALIDADO | Arquivo local entregue na conversa. A versão do CI tem assinatura própria. |
| 43 | Estrutura iOS preparada para compilação | IMPLEMENTADO, MAS NÃO VALIDADO | Projeto, workspace, Podfile, permissões e configurações preparados no Linux. |
| 44 | GitHub Actions configurado | CONCLUÍDO E VALIDADO | Workflow versionado com gatilhos de PR e execução manual. O estado da execução consta na seção de integração contínua. |
| 45 | Documentação técnica atualizada | CONCLUÍDO E VALIDADO | Oito guias técnicos, índice, READMEs e inventário de rotas. |
| 46 | Alterações revisadas e versionadas | CONCLUÍDO E VALIDADO | Commits por assunto, árvores comparadas e verificação de espaços. |
| 47 | Pull Request disponibilizado para revisão | CONCLUÍDO E VALIDADO | PR nº 4 aberto para revisão, sem merge. |

## Pendências e uso pretendido

A entrega permite testar localmente a integração Android. Para homologação externa ainda são necessários servidor autorizado com TLS, bucket privado, serviço de e-mail e contas de teste aprovadas. A validação em aparelhos precisa cobrir câmera, permissões negadas, impressão e compartilhamento, interrupção de internet, fuso, reinício, notificações, armazenamento e acessibilidade. O app guarda um rascunho por operação e animal, com retificações separadas por registro. Uma resposta perdida exige conferência antes do reenvio. A verificação de revogação pelo aplicativo é periódica. Links já emitidos têm prazo próprio.

Antes da produção permanecem pendentes a validação dos identificadores definitivos, identidade visual dos ícones nativos, assinaturas oficiais, processo de verificação de profissionais, teste de volume e retenção, recuperação de backup e revisão de segurança e privacidade. Há somente arquivos de projeto para iOS. Não houve instalação real em Android ou iPhone, aprovação comercial ou deploy.

## Commits publicados

- [`73854e2`](https://github.com/assumcaonerd/universal-pet-health-record/commit/73854e2) feat(api): transact vet access, structured visits, amendments and idempotent writes
- [`755bda5`](https://github.com/assumcaonerd/universal-pet-health-record/commit/755bda5) test(api): verify Flutter writes against an isolated database and restrict development tokens
- [`2f9109a`](https://github.com/assumcaonerd/universal-pet-health-record/commit/2f9109a) build(mobile): add Android and iOS targets, HTTPS controls, fonts and locked dependencies
- [`6a30231`](https://github.com/assumcaonerd/universal-pet-health-record/commit/6a30231) fix(access): keep open reads revocable and limit reminder sources to owners
- [`ef4a09b`](https://github.com/assumcaonerd/universal-pet-health-record/commit/ef4a09b) feat(flutter): integrate veterinary records, access, offline drafts, PDF and reminders
- [`684b22b`](https://github.com/assumcaonerd/universal-pet-health-record/commit/684b22b) ci: run isolated integration tests and verify downloadable Android debug builds
- [`da7e139`](https://github.com/assumcaonerd/universal-pet-health-record/commit/da7e139) fix(dev): bind Compose to loopback and accept external secrets at runtime

O commit que inclui este relatório consta no histórico do PR. A lista acima cobre as revisões técnicas anteriores a ele.

## Inventário de arquivos

161 arquivos alterados em relação à origem, sem exclusões. O relatório também está incluído no inventário. Artefatos de compilação e arquivos locais de configuração ficaram fora do Git.

### Arquivos criados (99)

- `.gitignore`
- `backend/package-lock.json`
- `backend/prisma/migrations/20261212190000_clinical_access/migration.sql`
- `backend/prisma/migrations/20261212191000_align_legacy_schema/migration.sql`
- `backend/prisma/migrations/20261212192000_align_legacy_indexes/migration.sql`
- `backend/src/access-grants/clinical-access.ts`
- `backend/src/access-grants/dto/resolve.dto.ts`
- `backend/src/medical-records/dto/clinical-fields.dto.ts`
- `backend/src/prisma/prisma-error.filter.ts`
- `backend/test/clinical.e2e-spec.ts`
- `backend/test/mobile-live.sh`
- `docs/API_INTEGRATION.md`
- `docs/ARCHITECTURE.md`
- `docs/BUILD_ANDROID.md`
- `docs/BUILD_IOS.md`
- `docs/IMPLEMENTATION_REPORT.md`
- `docs/MOBILE_SETUP.md`
- `docs/OFFLINE_SYNC.md`
- `docs/SECURITY.md`
- `mobile-app/.gitignore`
- `mobile-app/.metadata`
- `mobile-app/android/.gitignore`
- `mobile-app/android/app/build.gradle.kts`
- `mobile-app/android/app/src/debug/AndroidManifest.xml`
- `mobile-app/android/app/src/debug/res/xml/network_security_config.xml`
- `mobile-app/android/app/src/main/AndroidManifest.xml`
- `mobile-app/android/app/src/main/kotlin/br/com/capixabatechlabs/universal_pet_health_record/MainActivity.kt`
- `mobile-app/android/app/src/main/res/drawable-v21/launch_background.xml`
- `mobile-app/android/app/src/main/res/drawable/launch_background.xml`
- `mobile-app/android/app/src/main/res/mipmap-hdpi/ic_launcher.png`
- `mobile-app/android/app/src/main/res/mipmap-mdpi/ic_launcher.png`
- `mobile-app/android/app/src/main/res/mipmap-xhdpi/ic_launcher.png`
- `mobile-app/android/app/src/main/res/mipmap-xxhdpi/ic_launcher.png`
- `mobile-app/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png`
- `mobile-app/android/app/src/main/res/values-night/styles.xml`
- `mobile-app/android/app/src/main/res/values/styles.xml`
- `mobile-app/android/app/src/profile/AndroidManifest.xml`
- `mobile-app/android/build.gradle.kts`
- `mobile-app/android/gradle.properties`
- `mobile-app/android/gradle/wrapper/gradle-wrapper.properties`
- `mobile-app/android/settings.gradle.kts`
- `mobile-app/assets/fonts/LICENSE.txt`
- `mobile-app/assets/fonts/LiberationSans-Bold.ttf`
- `mobile-app/assets/fonts/LiberationSans-Regular.ttf`
- `mobile-app/ios/.gitignore`
- `mobile-app/ios/Flutter/AppFrameworkInfo.plist`
- `mobile-app/ios/Flutter/Debug.xcconfig`
- `mobile-app/ios/Flutter/Release.xcconfig`
- `mobile-app/ios/Podfile`
- `mobile-app/ios/Runner.xcodeproj/project.pbxproj`
- `mobile-app/ios/Runner.xcodeproj/project.xcworkspace/contents.xcworkspacedata`
- `mobile-app/ios/Runner.xcodeproj/project.xcworkspace/xcshareddata/IDEWorkspaceChecks.plist`
- `mobile-app/ios/Runner.xcodeproj/project.xcworkspace/xcshareddata/WorkspaceSettings.xcsettings`
- `mobile-app/ios/Runner.xcodeproj/xcshareddata/xcschemes/Runner.xcscheme`
- `mobile-app/ios/Runner.xcworkspace/contents.xcworkspacedata`
- `mobile-app/ios/Runner.xcworkspace/xcshareddata/IDEWorkspaceChecks.plist`
- `mobile-app/ios/Runner.xcworkspace/xcshareddata/WorkspaceSettings.xcsettings`
- `mobile-app/ios/Runner/AppDelegate.swift`
- `mobile-app/ios/Runner/Assets.xcassets/AppIcon.appiconset/Contents.json`
- `mobile-app/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-1024x1024@1x.png`
- `mobile-app/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-20x20@1x.png`
- `mobile-app/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-20x20@2x.png`
- `mobile-app/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-20x20@3x.png`
- `mobile-app/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-29x29@1x.png`
- `mobile-app/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-29x29@2x.png`
- `mobile-app/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-29x29@3x.png`
- `mobile-app/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-40x40@1x.png`
- `mobile-app/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-40x40@2x.png`
- `mobile-app/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-40x40@3x.png`
- `mobile-app/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-60x60@2x.png`
- `mobile-app/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-60x60@3x.png`
- `mobile-app/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-76x76@1x.png`
- `mobile-app/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-76x76@2x.png`
- `mobile-app/ios/Runner/Assets.xcassets/AppIcon.appiconset/Icon-App-83.5x83.5@2x.png`
- `mobile-app/ios/Runner/Assets.xcassets/LaunchImage.imageset/Contents.json`
- `mobile-app/ios/Runner/Assets.xcassets/LaunchImage.imageset/LaunchImage.png`
- `mobile-app/ios/Runner/Assets.xcassets/LaunchImage.imageset/LaunchImage@2x.png`
- `mobile-app/ios/Runner/Assets.xcassets/LaunchImage.imageset/LaunchImage@3x.png`
- `mobile-app/ios/Runner/Assets.xcassets/LaunchImage.imageset/README.md`
- `mobile-app/ios/Runner/Base.lproj/LaunchScreen.storyboard`
- `mobile-app/ios/Runner/Base.lproj/Main.storyboard`
- `mobile-app/ios/Runner/Info.plist`
- `mobile-app/ios/Runner/Runner-Bridging-Header.h`
- `mobile-app/ios/Runner/Runner.entitlements`
- `mobile-app/ios/RunnerTests/RunnerTests.swift`
- `mobile-app/lib/core/api_config.dart`
- `mobile-app/lib/screens/clinical_form.dart`
- `mobile-app/lib/screens/identify_screen.dart`
- `mobile-app/lib/screens/medical_record_form_screen.dart`
- `mobile-app/lib/screens/pdf_screen.dart`
- `mobile-app/lib/screens/prescription_form_screen.dart`
- `mobile-app/lib/screens/professional_record.dart`
- `mobile-app/lib/screens/vaccination_form_screen.dart`
- `mobile-app/lib/services/pdf_export_service.dart`
- `mobile-app/lib/services/professional_access.dart`
- `mobile-app/pubspec.lock`
- `mobile-app/test/api_live.dart`
- `mobile-app/test/integration_contract_test.dart`
- `mobile-app/tool/validate_api.py`

### Arquivos modificados (62)

- `.github/workflows/ci.yml`
- `README.md`
- `backend/.dockerignore`
- `backend/.env.example`
- `backend/Dockerfile`
- `backend/README.md`
- `backend/prisma/schema.prisma`
- `backend/src/access-grants/access-grants.controller.ts`
- `backend/src/access-grants/access-grants.module.ts`
- `backend/src/access-grants/access-grants.service.ts`
- `backend/src/account/account.service.ts`
- `backend/src/allergies/allergies.service.ts`
- `backend/src/app.module.ts`
- `backend/src/auth/auth.module.ts`
- `backend/src/auth/auth.service.ts`
- `backend/src/auth/jwt-auth.guard.ts`
- `backend/src/auth/totp.service.ts`
- `backend/src/clinical-attachments/clinical-attachments.service.ts`
- `backend/src/clinical-attachments/dto/register-clinical-attachment.dto.ts`
- `backend/src/email/email.service.ts`
- `backend/src/main.ts`
- `backend/src/medical-records/dto/amend-medical-record.dto.ts`
- `backend/src/medical-records/dto/create-medical-record.dto.ts`
- `backend/src/medical-records/medical-records.service.spec.ts`
- `backend/src/medical-records/medical-records.service.ts`
- `backend/src/organizations/organization-access.service.ts`
- `backend/src/pets/dto/create-pet.dto.ts`
- `backend/src/pets/dto/update-pet.dto.ts`
- `backend/src/pets/pets.controller.ts`
- `backend/src/pets/pets.service.ts`
- `backend/src/prescriptions/dto/create-prescription.dto.ts`
- `backend/src/prescriptions/prescriptions.service.ts`
- `backend/src/professionals/professionals.service.ts`
- `backend/src/storage/storage.service.ts`
- `backend/src/sync/sync.service.ts`
- `backend/src/vaccinations/dto/create-vaccination.dto.ts`
- `backend/src/vaccinations/vaccinations.service.ts`
- `docker-compose.yml`
- `docs/README.md`
- `docs/api-specs/openapi.yaml`
- `mobile-app/README.md`
- `mobile-app/lib/core/api_client.dart`
- `mobile-app/lib/core/offline_store.dart`
- `mobile-app/lib/core/session_store.dart`
- `mobile-app/lib/main.dart`
- `mobile-app/lib/models/clinical_models.dart`
- `mobile-app/lib/models/pet.dart`
- `mobile-app/lib/screens/clinical_documents_screen.dart`
- `mobile-app/lib/screens/home_screen.dart`
- `mobile-app/lib/screens/pet_detail_screen.dart`
- `mobile-app/lib/screens/pet_edit_screen.dart`
- `mobile-app/lib/screens/pet_form_screen.dart`
- `mobile-app/lib/screens/pet_share_screen.dart`
- `mobile-app/lib/screens/reminders_screen.dart`
- `mobile-app/lib/screens/security_screen.dart`
- `mobile-app/lib/services/auth_service.dart`
- `mobile-app/lib/services/document_service.dart`
- `mobile-app/lib/services/notification_service.dart`
- `mobile-app/lib/services/offline_sync_service.dart`
- `mobile-app/lib/services/reminder_service.dart`
- `mobile-app/lib/services/reminder_state_service.dart`
- `mobile-app/pubspec.yaml`
