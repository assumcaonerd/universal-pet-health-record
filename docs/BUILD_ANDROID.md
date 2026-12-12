# Android de desenvolvimento

O APK local entregue usa `http://127.0.0.1:3000/api`. O telefone chega ao computador pelo redirecionamento USB. Sem a API em execução e sem o redirecionamento, o arquivo pode ser instalado, mas cadastro e login não funcionarão.

## Instalação por USB

1. Inicie a API no computador pelo [guia local](MOBILE_SETUP.md) e confirme a resposta de `/api/health`.
2. Em um aparelho de teste Android 7.0 ou posterior, habilite depuração USB e conecte-o ao computador de confiança. Autorize a chave desse computador no aparelho.
3. No diretório do download, com Android Platform Tools disponível, execute os comandos abaixo. A lista deve identificar o aparelho como `device`.

```bash
adb devices
adb reverse tcp:3000 tcp:3000
adb install -r UPHR-0.1.0-debug.apk
```

4. Abra **Universal Pet Health Record** e use as contas sintéticas do ambiente. Refaça o redirecionamento se reconectar o cabo. Ao terminar, execute `adb reverse --remove tcp:3000` e desative a depuração.
5. Para conferir o arquivo no Windows, use `Get-FileHash .\UPHR-0.1.0-debug.apk -Algorithm SHA256`. Em Linux use `sha256sum UPHR-0.1.0-debug.apk`. Confira o resumo com o do relatório correspondente.

O parâmetro `-r` tenta manter uma instalação compatível. Uma assinatura de debug diferente pode impedir a atualização. Não apague dados ou rascunhos para contornar esse erro.

## Compilar

A partir de `mobile-app` use Flutter 3.38.9, JDK 21, Android SDK 36, Gradle 8.14, Android Gradle Plugin 8.11.1 e Kotlin 2.2.20. O código Java/Kotlin tem alvo 17. O ID de desenvolvimento é `br.com.capixabatechlabs.universal_pet_health_record`.

```bash
flutter pub get --enforce-lockfile
flutter analyze --no-pub
flutter test --no-pub
flutter build apk --debug --no-pub --dart-define=API_BASE_URL=http://127.0.0.1:3000/api
```

Sem a definição, `flutter build apk --debug` usa `10.0.2.2:3000` para o emulador. Para homologação externa defina `API_BASE_URL` com a URL real e autorizada em HTTPS, sem segredos. Depois execute em Bash.

```bash
python3 tool/validate_api.py
flutter build apk --debug --no-pub --dart-define="API_BASE_URL=$API_BASE_URL"
apk=build/app/outputs/flutter-apk/app-debug.apk
unzip -tq "$apk"
"$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --verbose --print-certs "$apk"
"$ANDROID_HOME/build-tools/36.0.0/aapt" dump badging "$apk"
sha256sum "$apk"
```

## GitHub Actions

O workflow `CI` verifica o PR destinado à main, executa os testes com PostgreSQL e Flutter e arquiva o APK com manifesto, SHA-256 e identificação da revisão, por 14 dias. O artefato fica em **Actions**, na execução concluída, em **Artifacts**. É necessário acesso ao GitHub para o download. O hash do build remoto pode divergir do local por assinatura e configuração do ambiente.

Quando a versão do workflow com `workflow_dispatch` estiver na branch padrão, o comando **Run workflow** aceitará o campo `api_base_url`. Vazio seleciona USB local. Quando preenchido, o campo exige HTTPS externo. A verificação sintática não prova que o host existe ou que o acesso está autorizado. O workflow não executa deploy, assinatura comercial ou publicação em loja.
