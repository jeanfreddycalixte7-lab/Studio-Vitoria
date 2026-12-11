# Ativar o agendamento próprio (Supabase) — passo a passo

Tempo estimado: 30 minutos. Enquanto isso não for feito, o site continua funcionando
com a agenda do Cal.com (plano B automático), então **não há pressa nem risco** em publicar antes.

> Os arquivos de `database/tests/` são só para testes no computador. **Não rode no Supabase.**

## 1. Criar o projeto
1. Entre em **supabase.com** → crie a conta → **New project**.
2. Nome: `studio-vitoria`. Região: **South America (São Paulo)**. Crie uma senha forte para o banco e guarde-a.
3. Aguarde ~2 minutos até o projeto ficar pronto.

## 2. Criar as tabelas, as regras de segurança e os serviços
1. Menu **SQL Editor** → **New query**.
2. Abra o arquivo **`database/tudo-em-um.sql`**, copie TUDO, cole e clique **Run**. Deve aparecer "Success".
   (Ele contém `database/schema.sql` + `database/seed.sql` juntos. Se preferir, rode `database/schema.sql` e depois `database/seed.sql`, nessa ordem — o resultado é o mesmo.)
3. Pronto: tabelas, segurança (RLS), horário de funcionamento (seg–sex 14h–20h, sáb 9h–16h, dom fechado) e os 28 serviços com preços já estão criados.

## 3. Criar o login da Vitória
1. Menu **Authentication → Users → Add user → Create new user**.
2. E-mail e senha da Vitória. Marque **Auto Confirm User**.
3. No **SQL Editor**, rode (trocando pelo mesmo e-mail cadastrado):
```sql
insert into public.profiles (id, full_name)
select id, 'Vitória Farasco' from auth.users where email = 'EMAIL_DA_VITORIA@exemplo.com';
```
Sem este passo o login funciona, mas o painel não mostra nada (é proposital: só quem está em `profiles` é administradora).

## 4. Fechar o cadastro público
Em **Authentication** (seção "Sign In / Providers"), deixe **desligada** a opção **"Allow new users to sign up"**.
(Mesmo com ela ligada, quem não está em `profiles` não vê nem altera nenhum dado — mas é melhor fechar.)

## 5. Copiar a URL e a chave pública
1. Clique em **Connect** (topo do projeto) ou **Settings → API Keys**.
2. Copie a **Project URL** (`https://xxxx.supabase.co`).
3. Copie a **Publishable key** (`sb_publishable_...`). Se o projeto só tiver a chave `anon` (JWT começando com `eyJ`), ela também funciona.
4. **NUNCA** use a chave **secret** / **service_role** no site.

## 6. Colocar no site
Edite `js/config.js` (no GitHub: abra o arquivo → ícone do lápis):
```js
supabaseUrl: "https://xxxx.supabase.co",
supabaseKey: "sb_publishable_...",
```
Confirme o commit; a Vercel publica sozinha em ~1 minuto.

> Segurança: o `vercel.json` só permite que o site converse com `https://*.supabase.co`. Se um dia usar
> um domínio próprio no Supabase, adicione-o em `connect-src` dentro do `vercel.json`.

## 7. Teste obrigatório antes de divulgar
1. No celular, abra o site → "Agende seu horário" → faça uma reserva de verdade (aceite a política de privacidade).
2. Abra `seusite.vercel.app/admin.html`, entre com o login da Vitória e confira se a reserva aparece.
3. No painel, cancele a reserva de teste. Confirme que o horário volta a aparecer no site.
4. Tente reservar o mesmo horário de dois aparelhos ao mesmo tempo: só um deve conseguir.
5. Desative o Wi-Fi/dados por um instante ou use um link inválido em `supabaseUrl` para ver o plano B (Cal.com) assumir — depois corrija.

## 8. Usando o painel (`/admin.html`)
- **Agendamentos:** filtros *Hoje / 7 dias / Futuros / Passados*, busca por nome, telefone ou código, e os botões *Concluir*, *Faltou*, *Cancelar*, *Reativar* e *WhatsApp*.
- **Novo agendamento manual:** para quem marca por telefone ou presencialmente (impede horário duplicado e respeita bloqueios).
- **Bloquear horário:** folgas, feriados (24, 25 e 31/12, por exemplo — **não são bloqueados automaticamente**) e imprevistos.
- **Serviços e preços:** edite **duração, preço e se o serviço aparece no site**. O preço alterado aparece sozinho na tabela do site. Agendamentos já feitos mantêm o valor da época.
- Dica: adicione `admin.html` à tela inicial do celular da Vitória.

### Durações dos serviços (PROVISÓRIAS — a Vitória precisa confirmar)
Ajuste no painel, em **Serviços e preços**:

| Serviço | Duração provisória |
|---|---|
| Cílios — Colocação: Brasileiro | 2h |
| Cílios — Colocação: Sirena, Egípcio, Luxo, Fox Eyes, Mega Russo | 2h30 |
| Manutenção 15 dias: Brasileiro / demais | 1h / 1h15 |
| Manutenção 20 dias: Brasileiro / demais | 1h15 / 1h30 |
| Manutenção 25 dias: Brasileiro / demais | 1h30 / 1h45 |
| Design Personalizado / Spa Labial | 30 min |
| Design com Henna | 45 min |
| Brow Lamination | 1h |

Regras gerais (passo dos horários 30 min, antecedência mínima 2h, até 60 dias à frente, 3 reservas ativas por telefone,
cancelamento online até 12h antes) ficam em **Table Editor → settings**.

## 9. Plano B: Cal.com
- É usado automaticamente quando o Supabase não está configurado ou fora do ar.
- Mantenha o evento do Cal.com com a mesma disponibilidade (seg–sex 14h–20h, sáb 9h–16h, fuso **America/Sao_Paulo**) e o e-mail pessoal oculto.
- Os dois sistemas **não conversam entre si**: reservas feitas no Cal.com não aparecem no painel do site e vice-versa. Por isso o Cal.com é só emergência.
- O link está em `js/config.js` → `calLink`.

## 10. Quando tiver domínio próprio (SEO local)
1. Na Vercel: **Project → Settings → Domains** → adicione o domínio e siga o DNS.
2. Em `index.html`, no `<head>`, acrescente (trocando pelo endereço real):
```html
<link rel="canonical" href="https://SEUDOMINIO.com.br/">
<meta property="og:url" content="https://SEUDOMINIO.com.br/">
<meta property="og:image" content="https://SEUDOMINIO.com.br/images/vitoria-farasco.jpg">
```
3. Crie `sitemap.xml` com a URL do site e acrescente `Sitemap: https://SEUDOMINIO.com.br/sitemap.xml` ao `robots.txt`.
4. No bloco de dados estruturados (`application/ld+json`) do `index.html`, acrescente `"url"`, a cidade (`addressLocality`) e o CEP (`postalCode`) **depois de confirmados**.
5. Cadastre no **Google Business Profile** com os mesmos nome, endereço, telefone e horário do site, e envie o site no **Google Search Console**.

## 11. LGPD e dados das clientes
- A página `privacidade.html` é um **texto-modelo** baseado nas práticas reais do site. **Recomenda-se revisão por um advogado** antes de divulgar.
- Nome e telefone ficam no Supabase. Para atender a um pedido de exclusão (SQL Editor):
```sql
delete from public.appointments where customer_phone = '11999999999';  -- só dígitos, com DDD
```
- Para definir uma regra de retenção (exemplo: apagar agendamentos com mais de 24 meses — a Vitória decide o prazo):
```sql
delete from public.appointments where starts_at < now() - interval '24 months';
```
- Backups dependem do plano do Supabase. Exporte os agendamentos de tempos em tempos (Table Editor → appointments → Export).

## Limitações que você precisa saber
- **Não há aviso automático para a Vitória** quando alguém agenda. Ela precisa abrir o painel. Avisos por e-mail/WhatsApp são uma próxima etapa possível.
- **Projeto gratuito do Supabase pausa após ~7 dias com pouco uso** (avisa por e-mail antes). Se pausar, o site volta sozinho para o Cal.com até você reativar em "Resume project". Plano pago nunca pausa — recomendado com o studio operando.
- Feriados e folgas não são automáticos (use *Bloquear horário*).

## Problemas comuns
| Sintoma | Causa provável |
|---|---|
| Site mostra a agenda do Cal.com | `supabaseUrl`/`supabaseKey` vazios, errados, ou projeto pausado |
| Login entra mas o painel fica vazio / "sem permissão" | Falta o passo 3 (inserir em `profiles`) |
| "E-mail ou senha incorretos" | Usuária não criada ou sem *Auto Confirm* |
| Agenda não carrega após trocar o domínio do Supabase | Ajustar `connect-src` no `vercel.json` |
| Horário "sumiu" | Bloqueio criado no painel ou antecedência mínima de 2h |
