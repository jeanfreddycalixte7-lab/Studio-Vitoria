-- =====================================================================
-- Dados iniciais — Studio Vitoria Farasco
-- Execute DEPOIS do schema.sql.
--
-- ATENÇÃO: os PREÇOS vêm da tabela de valores enviada pela cliente.
-- As DURAÇÕES (duration_minutes) são PROVISÓRIAS — a Vitória precisa
-- confirmar quanto tempo leva cada serviço. Ajuste na tabela "services"
-- (Supabase → Table Editor → services → coluna duration_minutes).
-- =====================================================================

insert into public.settings (id) values (true) on conflict (id) do nothing;

-- Horário de funcionamento (0=domingo ... 6=sábado)
insert into public.business_hours (weekday, opens, closes) values
  (0, null,    null),
  (1, '14:00', '20:00'),
  (2, '14:00', '20:00'),
  (3, '14:00', '20:00'),
  (4, '14:00', '20:00'),
  (5, '14:00', '20:00'),
  (6, '09:00', '16:00')
on conflict (weekday) do update set opens = excluded.opens, closes = excluded.closes;

delete from public.services;  -- seed limpo (só rode em banco novo)

-- CÍLIOS: (grupo, volume, duração provisória, preço em centavos)
insert into public.services (category, group_name, name, duration_minutes, price_cents, sort_order) values
 ('cilios','Colocação','Volume Brasileiro',120,10000,10),
 ('cilios','Colocação','Volume Sirena',150,13500,11),
 ('cilios','Colocação','Volume Egípcio',150,13500,12),
 ('cilios','Colocação','Volume Luxo',150,15000,13),
 ('cilios','Colocação','Fox Eyes',150,17000,14),
 ('cilios','Colocação','Mega Russo',150,17000,15),

 ('cilios','Manutenção de 15 dias','Volume Brasileiro',60,8000,20),
 ('cilios','Manutenção de 15 dias','Volume Sirena',75,10500,21),
 ('cilios','Manutenção de 15 dias','Volume Egípcio',75,10500,22),
 ('cilios','Manutenção de 15 dias','Volume Luxo',75,12000,23),
 ('cilios','Manutenção de 15 dias','Fox Eyes',75,14000,24),
 ('cilios','Manutenção de 15 dias','Mega Russo',75,14000,25),

 ('cilios','Manutenção de 20 dias','Volume Brasileiro',75,8500,30),
 ('cilios','Manutenção de 20 dias','Volume Sirena',90,11500,31),
 ('cilios','Manutenção de 20 dias','Volume Egípcio',90,11500,32),
 ('cilios','Manutenção de 20 dias','Volume Luxo',90,13000,33),
 ('cilios','Manutenção de 20 dias','Fox Eyes',90,14500,34),
 ('cilios','Manutenção de 20 dias','Mega Russo',90,14500,35),

 ('cilios','Manutenção de 25 dias','Volume Brasileiro',90,9000,40),
 ('cilios','Manutenção de 25 dias','Volume Sirena',105,12000,41),
 ('cilios','Manutenção de 25 dias','Volume Egípcio',105,12000,42),
 ('cilios','Manutenção de 25 dias','Volume Luxo',105,14000,43),
 ('cilios','Manutenção de 25 dias','Fox Eyes',105,15500,44),
 ('cilios','Manutenção de 25 dias','Mega Russo',105,15500,45),

 ('sobrancelhas','Sobrancelhas','Design Personalizado',30,3000,50),
 ('sobrancelhas','Sobrancelhas','Design com Henna',45,4000,51),
 ('sobrancelhas','Sobrancelhas','Brow Lamination',60,10000,52),
 ('sobrancelhas','Sobrancelhas','Spa Labial',30,3000,53);
