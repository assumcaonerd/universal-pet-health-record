# 🐾 Universal Pet Health Record (Prontuário Universal do Pet)

O Universal Pet Health Record reúne identificação, vacinas, consultas, prescrições, alergias e documentos de um animal. O objetivo é facilitar a continuidade dos cuidados entre clínicas com autorização do responsável.

## Versão móvel para testes

O responsável pode consultar a última cópia sincronizada, acompanhar doses, gerar PDF e autorizar uma consulta ou gravação. O veterinário verificado usa o mesmo app e apresenta o QR ou o token por um canal autenticado. Emitir e abrir uma autorização exige conexão. A câmera lê o código impresso. A leitura de um chip implantado exige equipamento próprio.

O projeto utiliza Flutter e Material 3, NestJS com TypeScript, Prisma e PostgreSQL. Os anexos usam um bucket privado compatível com S3. O cliente armazena dados por conta no armazenamento seguro do sistema. O servidor aplica os limites de acesso e preserva as versões das consultas.

- [Configuração do ambiente](docs/MOBILE_SETUP.md) e [arquitetura](docs/ARCHITECTURE.md)
- [Instalação do APK e Actions](docs/BUILD_ANDROID.md) e [preparação para iOS](docs/BUILD_IOS.md)
- [API e compartilhamento](docs/API_INTEGRATION.md), [sincronização](docs/OFFLINE_SYNC.md) e [segurança](docs/SECURITY.md)
- [Resultados dos testes e limites da entrega](docs/IMPLEMENTATION_REPORT.md)

## Visão de produto

Os itens seguintes descrevem o escopo de longo prazo. O portal de clínicas, a integração com petshops e hotéis, a biometria e os leitores externos continuam fora da validação desta versão. O relatório identifica os recursos disponíveis para teste.

### 1. Identificação Inegociável
- Nome, Espécie, Raça, Pelagem/Cor, Data de Nascimento (ou idade estimada).
- **Identificação Biométrica/Eletrônica:** Número do Microchip (padrão ISO 11784/11785) e foto do focinho (biometria facial pet) ou impressão nasal.
- Árvore genealógica / Dados do Criador (se houver).
### 2. Histórico Médico e Clínico (Veterinários)
- **Alergias Críticas:** Alergia a medicamentos (ex: penicilina), alimentos ou anestésicos (destaque em vermelho no app).
- **Condições Crônicas:** Diabetes, insuficiência renal, cardiopatias.
- **Linha do Tempo de Consultas:** Diagnósticos, prescrições de uso contínuo e evoluções clínicas.
- **Laudos de Exames:** Upload de PDF/Imagens de exames de sangue, ultrassom, raio-x e eletrocardiograma.
### 3. Prevenção e Sanidade (Petshops e Clínicas)
- **Carteira de Vacinação Digital:** Vacinas aplicadas, lote, fabricante, veterinário responsável e data do próximo reforço (com alertas push para o tutor).
- **Controle de Parasitas:** Histórico de aplicação de anti-pulgas, carrapatos e vermífugos.
### 4. Estilo de Vida e Bem-Estar (Petshops)
- Dieta atual (marca, quantidade, restrições alimentares).
- Comportamento (nível de sociabilidade com outros cães/humanos, reações a fogos de artifício ou manuseio).
---
## Privacidade

O consentimento é temporário e revogável. O padrão é uma abertura de leitura por até 15 minutos. O controle de acesso no servidor e a proteção de dados no dispositivo têm limites documentados. A avaliação de privacidade e conformidade para uso comercial permanece pendente.

## 🤝 Como Contribuir
Este é um projeto aberto para o bem-estar animal.
1. Faça um *Fork* do projeto.
2. Crie sua *Branch* de funcionalidade (`git checkout -b feature/NovaFuncao`).
3. Faça o *Commit* (`git commit -m 'Adiciona suporte a leitor de microchip'`).
4. Faça o *Push* para a *Branch* (`git push origin feature/NovaFuncao`).
5. Abra um *Pull Request*.
