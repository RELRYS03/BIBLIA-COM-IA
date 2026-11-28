# Bible Chat · Reconstrução Android

APK de desenvolvimento `dev.biblechat.reconstrucao` 1.1.0 para Android 12L (API 32) ou posterior. Ele pode coexistir com o aplicativo de referência.

## Baixar para Android

- [APK de teste conectado ao site](https://github.com/RELRYS03/BIBLIA-COM-IA/raw/refs/heads/conta-ia/downloads/bible-chat-online.apk)
- [Site da Bíblia com IA](https://biblia-com-ia.relrys17.workers.dev/)
- [Instruções do site, contas e IA](server/README.md)

O APK pode ser testado sem conta em **Jornada de hoje → Criar minha jornada**. O cadastro próprio, os versículos sincronizados e a IA do chat já usam o serviço publicado. O login com Google e a explicação com Gemini dependem das credenciais opcionais do Google.

## Compilar e instalar

Requisitos: JDK 17+, Android SDK Platform 35, Android SDK Build-Tools 35.0.0, Bash e `zip`. Em um computador com `sdkmanager` configurado:

```sh
sdkmanager 'platforms;android-35' 'build-tools;35.0.0' 'platform-tools'
export ANDROID_SDK_ROOT=/caminho/para/android-sdk
./build.sh
adb install -r build/bible-chat-reconstrucao.apk
```

Para instalar o APK entregue diretamente, abra `bible-chat-reconstrucao.apk` em um dispositivo Android e permita a instalação pelo aplicativo que abriu o arquivo, se o sistema solicitar. As atualizações precisam usar a mesma chave de desenvolvimento. O script cria a chave local em `build/development.p12`. O ZIP contém o código e os recursos. A chave usada na entrega fica no ambiente de construção.

## Referência e arquitetura

O primeiro anexo trazia o instalador Uptodown App Store 7.46 (`com.uptodown`). A referência adotada foi o XAPK público 5.1.08 (`com.basmo.BibleChat`, código 5108), obtido do APKPure e conferido pelo manifesto e pela assinatura. SHA-256 do APK base `14724ce441e8d646b7342c300bdfb6445325eb68d7a95477ff2ad1043dfd102b`. O certificado MD5 `1d198d694bf3619f407bd17f9a8e9a6b` coincide com o publicado pela Uptodown para o aplicativo.

- **Observado no pacote.** Kotlin, Jetpack Compose, API mínima 32, alvo 36, entrada `DriverActivity`, `DashboardActivity`, `NewOnboardingActivity`, serviços de áudio, notificações, widgets e papel de parede. O manifesto tem 21 atividades, 19 serviços, 28 receptores e quatro provedores. Os recursos indicam Firebase, autenticação, compras, mídia e dados remotos. A inspeção estática usou `aapt2`, `apksigner` e JADX.
- **Observado nas capturas oficiais.** Jornada com tarefas e progresso, leitor com barra de áudio, chat com sugestões e entrada de voz, catálogo de planos e tela de vídeos. A comparação usou as capturas do Google Play, uma versão pública do pacote e a interface renderizada em Chromium.
- **Decisões de reconstrução.** Uma `Activity` Android em Java carrega HTML, CSS e JavaScript locais em WebView. Esse caminho permite compilação direta pelo SDK sem dependências Gradle, leitura offline e chamadas nativas para as ações do Android. O onboarding reduzido, as telas auxiliares, rótulos em português e questões roteirizadas foram inferidos ou adaptados para o conteúdo local. A seleção de recursos está em `app/src/main/assets/art`.

Fontes da referência no [Google Play](https://play.google.com/store/apps/details?id=com.basmo.BibleChat), [APKPure](https://apkpure.net/bible-chat-holy-bible-study/com.basmo.BibleChat/download) e [Uptodown](https://com-basmo-biblechat.en.uptodown.com/android/download).

## Fluxos implementados

- Onboarding local, nome, interesses, navegação, configurações e idioma em português ou inglês.
- Jornada por data com versículo, diário, reflexão, oração, quiz, progresso e calendário.
- Bíblia offline com os 66 livros em duas traduções, busca por texto ou referência, seleção de capítulos, histórico, favoritos e notas. Áudio por texto para fala do Android, controles de reprodução e envio de versículos pelo menu do sistema.
- Planos locais de leitura e estudo, busca, biblioteca, progresso por dia e plano temático personalizado. O catálogo está identificado como conteúdo de demonstração.
- Chat com sugestões, histórico e respostas locais roteirizadas e identificadas. A ponte Android aciona o ditado do dispositivo e pode conectar um serviço HTTPS autorizado.
- Orações privadas, meditação com leitura em voz alta, prévia e aplicação de papel de parede estático e lembrete local diário. O horário do alarme é aproximado pelo Android.
- Catálogo de histórias com acesso às passagens bíblicas. A tela informa a ausência de fontes de vídeo autorizadas.

## Integrações e pendências do aplicativo de referência

| Função | O que falta |
| --- | --- |
| Chat com IA | Publicar o serviço descrito em [Conta, site e IA](server/README.md). |
| Login e assinatura | O servidor inclui conta própria e login Google opcional. Assinaturas e produtos pagos ficam para uma fase futura. |
| Comunidade, pedidos públicos e oração ao vivo | API, autenticação, regras de moderação e serviço de transmissão. |
| Vídeo, música e voz original | Catálogos, URLs e licenças. A leitura atual utiliza a voz do Android. |
| Sincronização, recomendações e planos oficiais | APIs e conteúdo do titular. |
| Widgets, papéis animados, proteção de tela e campanhas | Implementação adicional e recursos autorizados correspondentes. |

## Créditos do conteúdo

- **Bíblia Livre**, © 2018 Diego Santos, Mario Sérgio e Marco Teles. Texto convertido de VPL para JSON, sem alteração editorial. Licença [CC BY 3.0 BR](https://creativecommons.org/licenses/by/3.0/br/). [Edição de origem](https://ebible.org/details.php?id=porbr2018).
- **World English Bible**, domínio público. A seleção usa os 66 livros canônicos e conserva o texto exportado. [Edição de origem](https://ebible.org/details.php?id=eng-web).
- Hanken Grotesk e Newsreader sob SIL Open Font License 1.1. Consulte `licenses/`.

## Validação

A versão 1.1.0 foi compilada com a mesma chave de desenvolvimento. Os testes automatizados exercitam cadastro, recuperação, biblioteca compartilhada, Google e Gemini com respostas simuladas, consentimento da memória, detecção local de frases de crise e extensão da jornada. O Worker também passou pelo empacotamento de teste do Wrangler. O serviço foi publicado na Cloudflare. Cadastro, biblioteca, resposta do modelo e jornada inicial foram verificados no ambiente publicado. A validação nativa ainda precisa ser feita em um aparelho Android.

## Checkpoint da versão original

Código, corpus bíblico e APK assinados e compilados. O pacote inclui uma interface de navegação executável e marca explicitamente as telas que dependem de serviços externos. A instalação e as funções do sistema Android ainda precisam de validação em um aparelho. O emulador deste workspace encerrou na inicialização por falta do espaço de disco exigido para sua partição de dados. A comparação visual usa capturas oficiais e a renderização da reconstrução em Chromium.
