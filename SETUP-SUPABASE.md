# Ativar o agendamento próprio (Supabase) — passo a passo

Tempo estimado: 20 a 30 minutos. Enquanto isso não for feito, o site continua funcionando
com a agenda do Cal.com (plano B automático).

> Não rode nada de `database/tests/` no Supabase — aquilo é só para testes no computador.

## 1. Criar o projeto
1. Entre em **supabase.com** → crie a conta → **New project**.
2. Nome: `studio-vitoria`. Região: **South America (São Paulo)**. Crie uma senha forte para o banco e guarde-a.
3. Aguarde ~2 minutos até o projeto ficar pronto.

## 2. Criar as tabelas e as regras de segurança
1. Menu **SQL Editor** → **New query**.
2. Abra o arquivo `database/tudo-em-um.sql`, copie TUDO, cole e clique **Run**. Deve aparecer "Success". (Ele já inclui o passo 3, os serviços e preços.)
3. Pronto: não precisa rodar mais nada neste passo.

## 3. Criar o login da Vitória
1. Menu **Authentication → Users → Add user → Create new user**.
2. E-mail e senha da Vitória. Marque **Auto Confirm User**.
3. No **SQL Editor**, rode (trocando o e-mail pelo mesmo que você acabou de cadastrar):
```sql
insert into public.profiles (id, full_name)
select id, 'Vitória Farasco' from auth.users where email = 'EMAIL_DA_VITORIA@exemplo.com';
```
Sem este passo o login funciona, mas o painel não mostra nada (é proposital: só quem está em `profiles` é administradora).

## 4. Fechar o cadastro público
Em **Authentication** (seção de provedores / "Sign In"), deixe **desligada** a opção
**"Allow new users to sign up"**. Assim ninguém consegue criar conta. (Mesmo com ela ligada, quem
não está em `profiles` não vê nenhum dado — mas é melhor fechar.)

## 5. Copiar a URL e a chave pública
1. Clique em **Connect** (topo do projeto) ou **Settings → API Keys**.
2. Copie a **Project URL** (`https://xxxx.supabase.co`).
3. Copie a **Publishable key** (`sb_publishable_...`). Se o projeto só tiver a chave `anon` (JWT começando com `eyJ`), ela também funciona.
4. **NUNCA** use a chave **secret** / **service_role** no site.

## 6. Colocar no site
Edite `js/config.js`:
```js
supabaseUrl: "https://xxxx.supabase.co",
supabaseKey: "sb_publishable_...",
```
Envie para o GitHub; a Vercel publica sozinha em ~1 minuto.

## 7. Testar (faça antes de avisar clientes)
1. No celular, abra o site → "Agende seu horário" → faça uma reserva de verdade.
2. Abra `seusite.com/admin.html`, entre com o login da Vitória e confira se a reserva aparece.
3. No painel, cancele a reserva de teste. Confirme que o horário volta a aparecer no site.
4. Tente reservar o mesmo horário de dois aparelhos ao mesmo tempo: só um deve conseguir.

## 8. Ajustes que a Vitória precisa confirmar
**Duração dos serviços** (provisória!). Ajuste em **Table Editor → services → duration_minutes**:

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

Regras gerais em **Table Editor → settings**: passo dos horários (30 min), antecedência mínima
(120 min), até quantos dias à frente (60), máximo de reservas ativas por telefone (3), cancelamento
online até X horas antes (12).

**Folgas, feriados e imprevistos:** no painel (`/admin.html`) use **Bloquear horário**. Feriados
(ex.: 24, 25 e 31/12) NÃO são bloqueados automaticamente — bloqueie manualmente.

## Limitações que você precisa saber
- **Não há aviso automático para a Vitória** quando alguém agenda. Ela precisa abrir o painel
  (dica: adicionar `admin.html` à tela inicial do celular). Avisos por e-mail/WhatsApp são uma
  próxima etapa possível.
- **Projeto gratuito do Supabase pausa após ~7 dias com pouco uso** (ele avisa por e-mail antes).
  Se pausar, o site volta sozinho para o Cal.com até você reativar em "Resume project". Plano pago
  nunca pausa — recomendado quando o studio estiver operando.
- Dados pessoais (nome e telefone) ficam no Supabase. Vale ter uma política de privacidade simples
  no site (a tela já pede o consentimento da cliente).
- Backups dependem do plano do Supabase. Exporte os agendamentos de tempos em tempos
  (Table Editor → appointments → Export).
