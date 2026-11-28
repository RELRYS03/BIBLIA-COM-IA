# Conta, site e IA

O site e o APK usam o mesmo serviço HTTPS. O cadastro usa nome de usuário e senha ou, depois da configuração, o login oficial do Google. A conta sincroniza versículos salvos e as preferências que a pessoa autorizar. Notas, orações privadas, planos e progresso da jornada ficam no aparelho ou navegador em que foram criados. O texto livre do questionário e o chat online não são gravados pelo backend. Mensagens enviadas ao modelo são processadas pelo provedor da IA.

## Jornada

O plano inicial tem sete dias. O questionário aborda objetivo, tempo de caminhada, práticas, minutos disponíveis, tradução e, opcionalmente, um texto livre. Cada dia tem uma referência verificada, reflexão e prática. O usuário pode estender por 7 ou 14 dias sem perder o progresso do plano anterior. Em modo local, a jornada usa as escolhas do questionário e as passagens selecionadas no aparelho. Em modo online, a IA adapta a escrita e as atividades aos dados enviados para aquela jornada.

A pessoa pode pedir para salvar escolhas estruturadas na sua conta. Elas ficam disponíveis ao chat e podem ser apagadas em **Minha conta → Preferências da IA**. Convites para desabafar não devem sugerir que uma IA lê pensamentos, representa Deus ou substitui atendimento profissional. O atalho de ajuda humana funciona sem login. Frases reconhecidas como sinal de crise interrompem a geração por IA e apresentam orientação imediata. Esse recurso não faz triagem clínica, monitoramento ou contato automático com serviços de emergência.

## Serviço publicado

O cadastro, a biblioteca e o Workers AI estão ativos no [site Bíblia com IA](https://biblia-com-ia.relrys17.workers.dev/). O APK de teste online já vem com essa origem configurada. As opções do Google permanecem disponíveis para configuração posterior.

## Publicar outra instância na sua conta Cloudflare

1. Entre na conta que vai operar o app com `npx wrangler@4 login`. Use o plano **Workers Free**, se quiser operar apenas dentro da cota gratuita.
2. Crie um banco com `npx wrangler@4 d1 create biblia-com-ia`. Preencha o `database_id` exibido na seção `d1_databases` de `wrangler.toml`.
3. Aplique as migrações com `npx wrangler@4 d1 migrations apply biblia-com-ia --remote`.
4. Execute `npx wrangler@4 secret put AUTH_PEPPER` e informe um valor aleatório longo, de pelo menos 32 caracteres. Guarde esse segredo no serviço. A mudança desse valor invalida senhas que foram cadastradas com o valor anterior.
5. Execute `npx wrangler@4 deploy` e anote o endereço HTTPS. Esse endereço abre o site. No APK, use **Perfil → Entrar → Conectar serviço** para apontar para a mesma origem. Para entregar o APK já apontado ao serviço, compile com `BIBLECHAT_SERVICE_URL=https://seu-endereco ./build.sh`.

A IA do chat usa Workers AI no servidor. O plano da Cloudflare tem cota de uso e o app aplica limites diários próprios. Ao atingir o limite, o usuário pode responder no modo local. Os limites comerciais do provedor podem mudar.

## Google, Gemini e outros provedores

- **Entrar com Google**. No Google Cloud Console, crie um cliente OAuth do tipo Web e registre `https://seu-endereco/api/google/callback` como URI de redirecionamento. Configure `PUBLIC_ORIGIN`, `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` com `wrangler secret put <NOME>`. O APK abre o navegador para o login. A mesma identidade Google abre a mesma conta no site e no app. Contas já criadas com senha ficam separadas das contas Google.
- **Gemini para explicar versículos**. Crie uma chave no Google AI Studio e registre-a com `wrangler secret put GEMINI_API_KEY`. O serviço envia à Gemini só a referência e o texto público da Bíblia. O chat de acolhimento e o desabafo do questionário não passam por essa rota. Configure `GEMINI_MODEL` se o modelo padrão `gemini-3.1-flash-lite` estiver indisponível no seu projeto.
- **ChatGPT, Claude e Gemini externos**. Os atalhos abrem os sites oficiais sem encaminhar mensagens do usuário. Compartilhar a franquia do ChatGPT Go dentro do aplicativo exige aprovação como parceiro e consentimento do usuário. Claude e Gemini têm suas próprias regras para acesso por API.

Nenhuma chave dos provedores deve ir no APK, no navegador ou no repositório.

## Testes

Use Node.js 24 ou superior para executar `node --test server/tests/*.test.mjs`. O teste usa SQLite em memória e respostas simuladas nas integrações externas. Para conferir o empacotamento do Worker, execute `npx wrangler@4 deploy --dry-run`.

Referências [Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/), [Gemini](https://ai.google.dev/gemini-api/docs/pricing), [termos Gemini](https://ai.google.dev/gemini-api/terms), [gerenciamento da franquia ChatGPT](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites) e [SAMU](https://www.gov.br/saude/pt-br/composicao/saes/samu-192).
