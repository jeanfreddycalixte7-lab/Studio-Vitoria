# Studio Vitória Farasco — site com agendamento online (by BELIVA)

Site estático (HTML + CSS + JavaScript puro), sem build e sem dependências. Hospedagem: **GitHub + Vercel**.
Agendamento próprio com **Supabase** (PostgreSQL) e plano B automático com **Cal.com**.

## Estrutura
```
index.html              site (cílios, sobrancelhas, certificações, galeria, preços, agenda, contato)
privacidade.html        política de privacidade (LGPD)
admin.html              painel da Vitória (login) — não indexado pelo Google
favicon.svg  robots.txt  vercel.json (cabeçalhos de segurança e cache)
css/style.css           estilos do site e da agenda   |  css/admin.css  estilos do painel
js/config.js            DADOS DO STUDIO (WhatsApp, Instagram, Cal.com, chaves públicas do Supabase)
js/api.js               comunicação com o Supabase + plano B (Cal.com)
js/booking.js           agendamento: serviço → data → horário → dados → confirmação, cancelamento
js/admin.js             painel: agenda, busca, agendamento manual, bloqueios, serviços e preços
js/script.js            menu, galeria, animações, links de contato
fonts/                  fontes do próprio site (sem Google Fonts)
images/                 fotos reais (troque mantendo o mesmo nome do arquivo)
database/tudo-em-um.sql tabelas + segurança + serviços/preços (rodar no Supabase) = schema.sql + seed.sql
database/tests/         testes do banco (opcional, só no computador — NÃO rodar no Supabase)
SETUP-SUPABASE.md       passo a passo para ativar o agendamento próprio, painel, domínio, LGPD
DADOS-DO-CLIENTE.md     tudo que o cliente já enviou (preços, horários, contatos)
RELATORIO-FINAL.md      o que foi feito, testes realizados e pendências
```

## Como editar
- Telefone, Instagram, link do Cal.com, chaves do Supabase: `js/config.js`
- Textos e fotos: `index.html` e `images/` (troque a foto mantendo o nome do arquivo)
- Preços e durações: pelo painel (`/admin.html` → Serviços e preços); a tabela do site se atualiza sozinha
- Cores: variáveis no topo de `css/style.css`

## Publicar (GitHub + Vercel)
1. Suba todos os arquivos para o repositório no GitHub (o `index.html` fica na raiz)
2. Na Vercel: Add New → Project → escolha o repositório → Deploy (sem configurar nada)
3. Cada alteração enviada ao GitHub publica sozinha em ~1 minuto

## Agendamento
Siga `SETUP-SUPABASE.md` para ativar o sistema próprio. Enquanto `supabaseUrl`/`supabaseKey` estiverem
vazios em `js/config.js` (ou se o Supabase estiver fora do ar), o site mostra a agenda do Cal.com.

## Segurança
- Nenhuma chave secreta no código: só a chave **pública** do Supabase (protegida por regras RLS no banco).
- Horário duplicado é impossível: o banco recusa reservas sobrepostas, mesmo com cliques simultâneos.
- Só a administradora cadastrada em `profiles` lê ou altera agendamentos.
- `vercel.json` aplica política de segurança de conteúdo (CSP), `nosniff`, anti-iframe e HSTS.
