# Preparação do iOS

A estrutura em `mobile-app/ios` inclui Runner, testes nativos do projeto base, workspace, Podfile, integração Flutter, configurações de build, descrição do uso de câmera e fotos, Keychain e delegado de notificações. O alvo mínimo configurado é iOS 13. O identificador provisório é `br.com.capixabatechlabs.universalPetHealthRecord`.

O ambiente Linux não dispõe de Xcode ou simulador Apple. A leitura estrutural dos arquivos não comprova que os pods, a compilação Swift e os serviços de sistema funcionem no iOS.

## Validação em macOS

Com Xcode, CocoaPods, Python 3 e Flutter 3.38.9 no macOS, defina `API_BASE_URL` com o endereço HTTPS autorizado. A fase de build do Xcode recusa distribuição sem essa configuração. Execute a partir da raiz.

```bash
cd mobile-app
flutter doctor -v
flutter pub get --enforce-lockfile
cd ios
pod install
cd ..
python3 tool/validate_api.py
flutter build ios --no-codesign --dart-define="API_BASE_URL=$API_BASE_URL"
open ios/Runner.xcworkspace
```

Para o simulador local, rode a API no Mac, inicie o simulador e selecione-o com `flutter run -d <id>` em debug. Para um iPhone físico, configure a equipe Apple, o identificador autorizado, o provisionamento e HTTPS acessível ao aparelho. Compilar sem assinatura não instala o aplicativo.

Confira no aparelho o diálogo de câmera e sua recusa, leitura de QR, seleção de foto, gravação no Keychain, PDF, impressão, compartilhamento, fuso, notificações e troca de conta. Nenhum certificado ou chave Apple faz parte do repositório.
