# Dados locais e sincronização

| Tipo de dado | O que fica no aparelho | Como volta ao servidor |
| --- | --- | --- |
| Animais da conta | Última lista, com alterações locais pendentes | Alterações de cadastro entram na fila por evento |
| Alergias | Dados sincronizados e eventos permitidos de inclusão ou desativação | Envio por lote com identificador estável |
| Prontuário do responsável | Cópia com horário, consultas, vacinas, prescrições, alergias e lista de exames quando disponível | Leitura atualizada ao abrir os detalhes ou recuperar a conexão |
| Prontuário compartilhado | Visualização temporária em memória | Uma nova abertura exige autorização válida |
| Trabalho do profissional | Um rascunho por conta, animal e tipo de operação. Emendas incluem o identificador do atendimento e a versão | Recuperação autorizada e envio deliberado pelo profissional |
| Lembretes | Preferências, fontes, identificadores e estados por conta | Eventos locais e recuperação paginada com cursor. A adesão clínica é confirmada pela API |

## Quando a conexão cai

A lista e o detalhe mostram o modo offline quando usam a cópia local. Dados de uma conta ficam segregados no armazenamento seguro. O app não migra automaticamente cópias antigas sem titular identificável. A primeira sincronização após a atualização exige login quando não houver sessão reconhecida.

O cliente observa a conectividade, tenta enviar a fila ao voltar à tela inicial e busca os estados por cursor. Uma falha de rede conserva o identificador do evento. O servidor aceita o reenvio idempotente. Alterações de cadastro com conflito permanecem pendentes até o responsável escolher a versão oficial ou reaplicar sua alteração com base na versão mais recente.

Uma consulta profissional perde a visualização se a revalidação falhar. Campos digitados em formulário já aberto podem ser salvos como rascunho. A revogação ou expiração conhecida fecha o acesso e tenta preservar a edição pendente no armazenamento seguro. O token do QR não faz parte do rascunho. Um rascunho só pode ser recuperado depois da nova conferência da autorização para aquele animal. Uma emenda desatualizada exige conferência do histórico.

O formulário persiste a tentativa antes da transmissão. Um rascunho salvo sem envio ainda não iniciou uma gravação. Se a resposta se perder após o envio, o resultado é incerto. Confira o histórico e repita a mesma operação com o mesmo identificador. O servidor devolve o recibo da gravação já existente ou cria a operação que faltava, se autorizada. Um conflito não deve ser resolvido criando outra prescrição automaticamente.

## Agendamento

A lista inicial busca as fontes dos lembretes separadamente. O serviço escolhe a cópia mais recente entre essa lista e o prontuário completo. Recalcula vacinas, retornos e doses conforme preferências e estados. Doses precisam de início, término, intervalo, frequência e dosagem. O horário de uma dose não recebe a antecedência de vacina ou retorno.

O horizonte é de 45 dias, limitado a 256 ocorrências por prescrição em cada cálculo e aos 60 próximos alertas no sistema. A atualização do aplicativo recompõe a agenda. O serviço serializa cancelamento e reagendamento, aplica o fuso do dispositivo e usa texto genérico na tela bloqueada. Android registra receptores de reinicialização e usa alarmes inexatos. A entrega depende das permissões, bateria e políticas do aparelho. Mesmo sem notificações, a lista pode ser consultada.

A saída da conta desativa as chaves de acesso, apaga as credenciais locais e cancela os avisos. Avisos e cache local não substituem o prontuário confirmado pelo servidor. A revogação remota do logout depende de conectividade.
