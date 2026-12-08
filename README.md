# Studio Vitoria Farasco — site (by BELIVA)

Site estático (HTML + CSS + JS). Sem build, sem dependências.

## Estrutura
```
index.html            página única do site
admin.html            painel da Vitória (login) — não indexado pelo Google
css/style.css         estilos do site e da agenda
css/admin.css         estilos do painel
js/config.js          DADOS DO STUDIO (WhatsApp, Instagram, Cal.com, chaves do Supabase)
js/api.js             comunicação com o Supabase
js/booking.js         agendamento (serviço → data → horário → dados → confirmação)
js/admin.js           painel (agenda do dia, cancelar/concluir, bloquear horários)
js/script.js          menu, galeria, animações
database/schema.sql   tabelas, regras de horário e segurança (rodar no Supabase)
database/seed.sql     serviços, preços e horário de funcionamento
database/tests/       testes do banco (opcional, só no computador)
images/               fotos (troque mantendo o mesmo nome do arquivo)
SETUP-SUPABASE.md     passo a passo para ativar o agendamento próprio
DADOS-DO-CLIENTE.md   tudo que o cliente já enviou
```

## Como editar
- Telefone, link do Cal.com, Instagram: `js/config.js`
- Preços e textos: `index.html`
- Cores: variáveis no topo de `css/style.css`
- Fotos: substitua o arquivo em `images/` com o mesmo nome

## Publicar (GitHub + Vercel)
1. Suba todos os arquivos para um repositório no GitHub
2. Na Vercel: Add New → Project → escolha o repositório → Deploy
3. Cada alteração enviada ao GitHub publica sozinha

Agendamento: siga `SETUP-SUPABASE.md` para ativar o sistema próprio. Enquanto `supabaseUrl`/`supabaseKey` estiverem vazios em `js/config.js`, o site usa a agenda do Cal.com (embutida quando o site está na Vercel).
