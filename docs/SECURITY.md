# Segurança e privacidade

## Limites de acesso

- A API valida o JWT e consulta a sessão referenciada por `sid`. Tokens legados sem sessão vinculada exigem renovação ou novo login. A troca de refresh token usa condição sobre o hash anterior. MFA continua disponível.
- Para acessar o prontuário compartilhado são necessários e-mail confirmado, perfil profissional verificado e autorização válida. Um vínculo de organização exige situação verificada e função permitida. Alterações no registro profissional voltam à análise. O aplicativo não aprova profissionais.
- O responsável só pode consultar diretamente os próprios animais. Uma busca por microchip feita pelo profissional é uma conferência dentro da autorização. O servidor limita chamadas de resolução e acesso aos anexos.
- O segredo de compartilhamento é aleatório. A persistência é por hash, e a resposta de emissão ou consulta tem `Cache-Control: no-store`. Não registre corpos de autenticação, links S3, QR, dados clínicos ou cabeçalhos de autorização em logs ou telemetria.
- O bloqueio da linha de autorização e o bloqueio transacional por autor e UUID protegem as gravações concorrentes. A emenda preserva autoria, motivo e versão anterior. Todo consumo é registrado na transação correspondente.

## Ambiente e armazenamento

Em desenvolvimento e testes isolados, o servidor pode devolver um código sintético de confirmação. Em homologação ou produção use configuração segura, provedor de e-mail e endereço público real para verificação. Fora de teste e desenvolvimento o JWT requer segredo configurado, e o TOTP usa uma chave privada própria. O arquivo `.env.example` contém parâmetros locais. Nunca o use como configuração definitiva.

O aplicativo aceita HTTPS para destino externo. Use TLS também no armazenamento de objetos e no provedor de e-mail. Mantenha o bucket privado. O registro verifica propriedade, referência, tamanho, tipo, assinatura inicial de PDF, JPEG ou PNG e resumo calculado a partir dos bytes. Essa conferência não substitui análise antimalware. Links já emitidos podem continuar válidos até seu prazo, mesmo depois de revogar a autorização. A revogação bloqueia novas emissões.

O cache por usuário utiliza Keychain ou armazenamento seguro Android. A cópia do proprietário pode ser lida offline dentro da sessão local reconhecida. A revogação remota não é instantânea em aparelho desconectado. Rascunhos não contêm token de compartilhamento. A conta que sai perde acesso ao cache e à fila. Os dados locais protegidos podem permanecer para o próximo login da mesma conta.

Dados exportados ou exibidos em aplicativos externos ficam sob as regras desses aplicativos. Exige-se confirmação antes de salvar, imprimir ou compartilhar o PDF. O app não implementa criptografia ponta a ponta controlada exclusivamente pelo proprietário.

## Antes de produção

Validar cadastro e revisão de profissionais, restauração de backups, retenção de registros e arquivos, descarte de rascunhos, proteção do aparelho, configuração de e-mail, TLS e limites de carga. Conferir a segregação das contas, a sessão offline, o processamento de anexos e o comportamento do sistema operacional em aparelhos reais. A entrega não certifica conformidade legal, segurança integral ou aptidão para uso clínico.
