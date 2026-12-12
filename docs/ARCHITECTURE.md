# Arquitetura do prontuário

O responsável mantém uma cópia protegida no telefone. A API é a autoridade sobre contas, animais, vínculos e gravações clínicas. O aplicativo Flutter atende tanto o responsável quanto o veterinário verificado. O mesmo usuário pode cuidar dos próprios animais e atender um animal compartilhado em fluxos separados.

| Diretório | Responsabilidade |
| --- | --- |
| `mobile-app/lib/core` | Destino da API, HTTP, sessão, cache por conta e fila |
| `mobile-app/lib/models` | Identificação, dados clínicos, adesão e lembretes |
| `mobile-app/lib/screens` | Telas do responsável e do profissional, formulários e prévia do PDF |
| `mobile-app/lib/services` | Acesso temporário, arquivos, PDF, sincronização e notificações |
| `mobile-app/android` e `ios` | Projetos nativos, permissões, nome e parâmetros de build |
| `backend/src` | Módulos NestJS, DTOs, autenticação e regras de negócio |
| `backend/prisma` | Esquema PostgreSQL e migrações ordenadas |
| `backend/test` e `mobile-app/test` | Testes HTTP, banco, cliente, modelos e interface |
| `.github/workflows/ci.yml` | Verificação do PR e compilação manual |
| `web-portal`, `schemas` e `docs/use-cases` | Referências mantidas fora da implementação móvel |

## Caminho de uma consulta

1. O responsável seleciona o animal e define nível, prazo e quantidade de usos. O servidor devolve o código opaco uma vez.
2. O veterinário apresenta seu JWT, o código e, opcionalmente, os 15 dígitos do chip. A API devolve os dados permitidos e os vínculos utilizáveis.
3. O formulário confere campos e datas. A tentativa de gravação tem um UUID estável e uma cópia local protegida. A API valida novamente os direitos no momento da escrita.
4. Uma transação PostgreSQL protege o limite de usos, cria o evento, registra o recibo e a auditoria. Um atendimento cria a versão 1. Uma retificação exige versão atual, autoria e justificativa.
5. O profissional vê o resultado confirmado enquanto a autorização continuar aberta. O responsável recebe a atualização ao sincronizar. A tela inicial busca também as fontes dos lembretes, sem baixar todo o prontuário de cada animal.

## Limites dos dados

Os anexos ficam em armazenamento de objetos privado. O PostgreSQL registra nome, referência, tipo, tamanho e resumo de integridade. O PDF é gerado no aparelho, com fontes Liberation Sans incluídas. O responsável pode selecionar uma foto, consultar os exames e confirmar a saída de um PDF. O documento registra a hora da geração, a última sincronização e lacunas conhecidas.

O PDF lista os exames. Ele não incorpora os binários de exames nem seus links temporários. A busca por chip utiliza texto e preserva zeros. A interface `MicrochipReader` reserva espaço para hardware externo. A câmera lê códigos impressos.

O acesso profissional atual carrega o histórico em uma única resposta. Históricos extensos exigem medição de memória e tempo antes de ampliar a escala. A fila e o cache usam o armazenamento seguro do sistema. A API não fornece sincronização instantânea por push.

Consulte [integração](API_INTEGRATION.md), [operação offline](OFFLINE_SYNC.md) e [segurança](SECURITY.md).
