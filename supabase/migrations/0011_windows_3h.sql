-- Horários de postar (Brasília): manhã 03h–12h · tarde 12h–17h · happy hour 17h–21h · noite 21h–03h
create or replace function public.br_window(p_at timestamptz default now())
returns table (starts timestamptz, ends timestamptz, label text)
language plpgsql stable set search_path = public as $$
declare l timestamp := p_at at time zone 'America/Sao_Paulo'; d date := l::date; h int := extract(hour from l);
        s timestamp; e timestamp; n text;
begin
  if h >= 3 and h < 12 then s := d + time '03:00'; e := d + time '12:00'; n := 'manhã';
  elsif h >= 12 and h < 17 then s := d + time '12:00'; e := d + time '17:00'; n := 'tarde';
  elsif h >= 17 and h < 21 then s := d + time '17:00'; e := d + time '21:00'; n := 'happy hour';
  elsif h >= 21 then s := d + time '21:00'; e := d + 1 + time '03:00'; n := 'noite';
  else s := d - 1 + time '21:00'; e := d + time '03:00'; n := 'noite';
  end if;
  return query select s at time zone 'America/Sao_Paulo', e at time zone 'America/Sao_Paulo', n;
end $$;
