#!/bin/bash
# Testes do banco (rodam num PostgreSQL local com o schema carregado)
DB=studio
q() { su postgres -c "psql -d $DB -Atq -c \"$1\"" 2>&1; }
qa() { su postgres -c "psql -d $DB -Atq -v ON_ERROR_STOP=0" <<< "$1" 2>&1; }
PASS=0; FAIL=0
ok()   { PASS=$((PASS+1)); echo "  PASS  $1"; }
bad()  { FAIL=$((FAIL+1)); echo "  FAIL  $1  (obtido: $2)"; }
eq()   { [ "$2" == "$3" ] && ok "$1" || bad "$1" "$2 | esperado: $3"; }

TZ_Q="(now() at time zone 'America/Sao_Paulo')::date"
dayof() { q "select d::date from generate_series($TZ_Q + 3, $TZ_Q + 14, interval '1 day') d where extract(dow from d)=$1 limit 1"; }
MON=$(dayof 1); SAT=$(dayof 6); SUN=$(dayof 0)
SVC=$(q "select id from services where group_name='Colocação' and name='Volume Brasileiro'")   # 120 min
SVC150=$(q "select id from services where group_name='Colocação' and name='Volume Luxo'")      # 150 min
reset() { q "truncate appointments, blocked_times" >/dev/null; }
slots() { q "select string_agg(to_char(slot_start at time zone 'America/Sao_Paulo','HH24:MI'), ',' order by slot_start) from get_available_slots('$1','$2')"; }
book() { q "select create_appointment('$1','$2'::timestamptz,'$3','$4',${5:-null})"; }
ts() { echo "$1 $2-03"; }   # data + hora local (UTC-3, sem horário de verão)
js() { echo "$1" | python3 -c "import sys,json; print(json.load(sys.stdin).get('$2'))"; }

echo "== Horário de funcionamento =="
reset
eq "domingo sem horários" "$(slots $SVC $SUN)" ""
eq "segunda 14:00–18:00 (120 min, passo 30)" "$(slots $SVC $MON)" "14:00,14:30,15:00,15:30,16:00,16:30,17:00,17:30,18:00"
eq "segunda 150 min: último início 17:30" "$(slots $SVC150 $MON | awk -F, '{print $NF}')" "17:30"
eq "sábado começa 09:00" "$(slots $SVC $SAT | cut -d, -f1)" "09:00"
eq "sábado 150 min: último início 13:30" "$(slots $SVC150 $SAT | awk -F, '{print $NF}')" "13:30"
eq "data passada sem horários" "$(slots $SVC $(q "select $TZ_Q - 1"))" ""
eq "além de 60 dias sem horários" "$(slots $SVC $(q "select $TZ_Q + 61"))" ""
eq "serviço inexistente sem horários" "$(slots 00000000-0000-0000-0000-000000000000 $MON)" ""
eq "antecedência mínima respeitada hoje" "$(q "select count(*) from get_available_slots('$SVC', $TZ_Q) where slot_start < now() + interval '120 minutes'")" "0"

echo "== Reserva e conflito =="
R=$(book $SVC "$(ts $MON 14:00)" "Maria Teste" "(11) 98888-7777")
eq "reserva 14:00 criada" "$(js "$R" ok)" "True"
eq "código gerado (8 caracteres)" "$(js "$R" code | awk '{print length($0)}')" "8"
eq "horários sobrepostos somem (14:00–15:30)" "$(slots $SVC $MON | cut -d, -f1-2)" "16:00,16:30"
R2=$(book $SVC "$(ts $MON 14:00)" "Outra Pessoa" "11977776666")
eq "mesmo horário recusado" "$(js "$R2" error)" "slot_taken"
R3=$(book $SVC "$(ts $MON 15:00)" "Outra Pessoa" "11977776666")
eq "horário parcialmente sobreposto recusado" "$(js "$R3" error)" "slot_taken"
R4=$(book $SVC "$(ts $MON 16:00)" "Outra Pessoa" "11977776666")
eq "horário logo após o término aceito (16:00)" "$(js "$R4" ok)" "True"
R5=$(book $SVC "$(ts $MON 14:10)" "Fora Do Passo" "11966665555")
eq "horário fora do passo de 30 min recusado" "$(js "$R5" error)" "slot_taken"
R6=$(book $SVC "$(ts $SUN 14:00)" "Domingo" "11966665555")
eq "domingo recusado" "$(js "$R6" error)" "slot_taken"
R7=$(book $SVC150 "$(ts $MON 19:00)" "Passa Do Fechamento" "11966665555")
eq "serviço que ultrapassa o fechamento recusado" "$(js "$R7" error)" "slot_taken"
eq "constraint do banco barra insert direto sobreposto" "$(qa "insert into appointments(service_id,service_name,price_cents,customer_name,customer_phone,starts_at,ends_at) select id,'x',0,'x','11999999999','$(ts $MON 14:30)','$(ts $MON 15:30)' from services limit 1;" | grep -c 'appointments_no_overlap')" "1"
q "update appointments set status='cancelled' where code='$(js "$R" code)'" >/dev/null
R8=$(book $SVC "$(ts $MON 14:00)" "Nova Cliente" "11955554444")
eq "horário cancelado volta a ficar livre" "$(js "$R8" ok)" "True"

echo "== Validação =="
reset
eq "nome vazio" "$(js "$(book $SVC "$(ts $MON 14:00)" ' ' 11988887777)" error)" "invalid_name"
eq "telefone curto" "$(js "$(book $SVC "$(ts $MON 14:00)" 'Ana' 12345)" error)" "invalid_phone"
eq "telefone com letras" "$(js "$(book $SVC "$(ts $MON 14:00)" 'Ana' 'abc')" error)" "invalid_phone"
eq "observação > 300" "$(js "$(book $SVC "$(ts $MON 14:00)" 'Ana' 11988887777 "'$(printf 'x%.0s' $(seq 1 301))'")" error)" "invalid_notes"
eq "normaliza +55" "$(q "select normalize_phone('+55 (11) 99753-7881')")" "11997537881"
RP=$(book $SVC "$(ts $MON 14:00)" 'Ana' '+55 11 98888-7777')
eq "aceita telefone com +55" "$(js "$RP" ok)" "True"
eq "telefone salvo só com dígitos" "$(q "select customer_phone from appointments limit 1")" "11988887777"
eq "XSS fica como texto (nome guardado literal)" "$(js "$(book $SVC "$(ts $MON 16:00)" '<img src=x onerror=alert(1)>' 11977776666)" ok)" "True"

echo "== Limites anti-abuso =="
reset
for h in 14:00 16:00 18:00; do book $SVC "$(ts $MON $h)" "Cliente A" "11944443333" >/dev/null; done
eq "limite de 3 ativos por telefone" "$(js "$(book $SVC "$(ts $SAT 09:00)" 'Cliente A' 11944443333)" error)" "too_many"
reset
q "update settings set max_bookings_per_hour=2" >/dev/null
book $SVC "$(ts $MON 14:00)" "A1" "11911111111" >/dev/null; book $SVC "$(ts $MON 16:00)" "A2" "11922222222" >/dev/null
eq "limite global por hora" "$(js "$(book $SVC "$(ts $MON 18:00)" 'A3' 11933333333)" error)" "busy"
q "update settings set max_bookings_per_hour=20" >/dev/null

echo "== Bloqueios =="
reset
q "insert into blocked_times(starts_at,ends_at,reason) values ('$(ts $MON 15:00)','$(ts $MON 17:00)','Médico')" >/dev/null
eq "bloqueio remove horários sobrepostos" "$(slots $SVC $MON)" "17:00,17:30,18:00"
eq "serviço não pode invadir bloqueio (reserva recusada)" "$(js "$(book $SVC "$(ts $MON 14:30)" 'Ana' 11988887777)" error)" "slot_taken"

echo "== Cancelamento pela cliente =="
reset
RC=$(book $SVC "$(ts $MON 14:00)" "Bia" "11988880000"); CODE=$(js "$RC" code)
eq "telefone errado não cancela" "$(js "$(q "select cancel_appointment('$CODE','11900000000')")" error)" "not_found"
eq "código errado não cancela" "$(js "$(q "select cancel_appointment('ZZZZZZZZ','11988880000')")" error)" "not_found"
eq "código+telefone corretos cancelam" "$(js "$(q "select cancel_appointment(lower('$CODE'),'(11) 98888-0000')")" ok)" "True"
eq "cancelar de novo recusado" "$(js "$(q "select cancel_appointment('$CODE','11988880000')")" error)" "not_active"
q "insert into appointments(service_id,service_name,price_cents,customer_name,customer_phone,starts_at,ends_at,code) select id,'x',0,'Cli','11977770000',now()+interval '3 hours',now()+interval '4 hours','SOON0001' from services limit 1" >/dev/null
eq "cancelamento em cima da hora recusado" "$(js "$(q "select cancel_appointment('SOON0001','11977770000')")" error)" "too_late"

echo "== Concorrência: 30 pessoas no mesmo horário =="
reset
seq 1 30 | xargs -P 30 -I{} su postgres -c "psql -d $DB -Atq -c \"select create_appointment('$SVC','$(ts $MON 14:00)'::timestamptz,'Cliente {}','119000000{}')\"" > /tmp/conc.txt 2>&1
eq "exatamente 1 reserva aceita" "$(grep -c '"ok": true' /tmp/conc.txt)" "1"
eq "29 recusadas (slot_taken)" "$(grep -c 'slot_taken' /tmp/conc.txt)" "29"
eq "1 linha no banco" "$(q "select count(*) from appointments")" "1"

echo "== Dias disponíveis =="
reset
eq "get_available_days: nenhum domingo" "$(q "select count(*) from get_available_days('$SVC', $TZ_Q, $TZ_Q + 20) where extract(dow from day)=0")" "0"
eq "get_available_days inclui a segunda" "$(q "select count(*) from get_available_days('$SVC', '$MON', '$MON')")" "1"
eq "get_available_days limita janela (>62 dias)" "$(q "select count(*) from get_available_days('$SVC', $TZ_Q, $TZ_Q + 100)")" "0"

echo "== Permissões (RLS) =="
reset
book $SVC "$(ts $MON 14:00)" "Cliente Real" "11988887777" >/dev/null
ADMIN=11111111-1111-1111-1111-111111111111; USER2=22222222-2222-2222-2222-222222222222
q "insert into auth.users(id,email) values ('$ADMIN','admin@x'),('$USER2','user@x') on conflict do nothing; insert into profiles(id,full_name) values ('$ADMIN','Vitória') on conflict do nothing" >/dev/null
as() { su postgres -c "psql -d $DB -Atq -v ON_ERROR_STOP=0" <<< "set role $1; select set_config('request.jwt.claims','{\"sub\":\"$2\"}',false); $3" 2>&1 | tail -n +2; }
eq "anon NÃO lê agendamentos" "$(as anon '' 'select count(*) from appointments' | grep -c 'permission denied')" "1"
eq "anon NÃO insere agendamento direto" "$(as anon '' "insert into appointments(service_id,service_name,price_cents,customer_name,customer_phone,starts_at,ends_at) select id,'x',0,'x','1',now(),now()+interval '1 hour' from services limit 1" | grep -c 'permission denied')" "1"
eq "anon NÃO lê bloqueios" "$(as anon '' 'select * from blocked_times' | grep -c 'permission denied')" "1"
eq "anon NÃO lê configurações" "$(as anon '' 'select * from settings' | grep -c 'permission denied')" "1"
eq "anon NÃO lê perfis" "$(as anon '' 'select * from profiles' | grep -c 'permission denied')" "1"
eq "anon lê serviços ativos" "$(as anon '' 'select count(*) from services')" "28"
eq "anon NÃO altera preço" "$(as anon '' "update services set price_cents=1" | grep -c 'permission denied')" "1"
eq "anon consegue agendar via função" "$(js "$(as anon '' "select create_appointment('$SVC','$(ts $MON 16:00)'::timestamptz,'Via Anon','11933332222')")" ok)" "True"
eq "usuário logado NÃO-admin vê 0 agendamentos" "$(as authenticated $USER2 'select count(*) from appointments')" "0"
eq "usuário logado NÃO-admin NÃO altera" "$(as authenticated $USER2 "update appointments set status='cancelled'; select count(*) from appointments where status='cancelled'" | tail -1)" "0"
eq "admin vê os agendamentos" "$(as authenticated $ADMIN 'select count(*) from appointments')" "2"
eq "admin cancela agendamento" "$(as authenticated $ADMIN "update appointments set status='cancelled', cancelled_by='admin' where customer_name='Via Anon'; select count(*) from appointments where status='cancelled'" | tail -1)" "1"
eq "admin cria bloqueio" "$(as authenticated $ADMIN "insert into blocked_times(starts_at,ends_at) values (now(),now()+interval '1 hour'); select count(*) from blocked_times" | tail -1)" "1"
eq "NÃO-admin NÃO cria bloqueio" "$(as authenticated $USER2 "insert into blocked_times(starts_at,ends_at) values (now(),now()+interval '1 hour')" | grep -c 'row-level security')" "1"

echo; echo "RESULTADO: $PASS passaram, $FAIL falharam"; exit $FAIL
