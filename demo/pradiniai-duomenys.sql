-- DEMO aplinkos pradiniai duomenys. VISKAS PRAMANYTA.
-- DĖMESIO: ištrina visus esamus įrašus ir istoriją. Paleiskite TIK DEMO duomenų bazėje.
-- Apsauga: veikia tik bazėje, kurioje administratorius sukūrė žymą public.demo_aplinka.
do $$ begin
  if to_regclass('public.demo_aplinka') is null then raise exception 'Tai ne DEMO duomenų bazė, nieko nepakeista.'; end if;
end $$;
begin;
delete from public.records where true;
insert into public.records (coll, id, data) values
('plan', '2027-01', '{"year": 2027, "group": "Mokymai", "name": "Pramanyti lauko stovyklos mokymai", "qty": 2, "net": 4000, "vat": 21, "price": 4840.0, "note": "", "done": false, "order": 1}'),
('plan', '2027-02', '{"year": 2027, "group": "Įranga", "name": "Pramanytos palapinės", "qty": 4, "net": 3000, "vat": 21, "price": 3630.0, "note": "", "done": false, "order": 2}'),
('plan', '2027-03', '{"year": 2027, "group": "Priemonės", "name": "Pramanytas asmeninių priemonių rinkinys", "qty": 20, "net": 150, "vat": 21, "price": 181.5, "note": "", "done": false, "order": 3}'),
('plan', '2027-04', '{"year": 2027, "group": "Kelionės išlaidos ir dienpinigiai", "name": "Pramanyta kelionė į pratybas", "qty": 10, "net": 450, "vat": 0, "price": 450.0, "note": "", "done": false, "order": 4}'),
('plan', '2027-05', '{"year": 2027, "group": "Projekto viešinimas", "name": "Pramanyti lankstinukai", "qty": 500, "net": 1.2, "vat": 21, "price": 1.45, "note": "", "done": true, "order": 5}'),
('plan', '2028-01', '{"year": 2028, "group": "Įranga", "name": "Pramanyti elektros generatoriai", "qty": 3, "net": 2500, "vat": 21, "price": 3025.0, "note": "", "done": false, "order": 1}'),
('plan', '2028-02', '{"year": 2028, "group": "Mokymai", "name": "Pramanytos bendros pratybos", "qty": 1, "net": 18000, "vat": 21, "price": 21780.0, "note": "", "done": false, "order": 2}'),
('plan', '2028-03', '{"year": 2028, "group": "Patalpos", "name": "Pramanyto sandėlio nuoma, mėn.", "qty": 12, "net": 600, "vat": 21, "price": 726.0, "note": "", "done": false, "order": 3}'),
('plan', '2029-01', '{"year": 2029, "group": "Įranga", "name": "Pramanyta vandens valymo įranga", "qty": 1, "net": 14000, "vat": 21, "price": 16940.0, "note": "", "done": false, "order": 1}'),
('plan', '2029-02', '{"year": 2029, "group": "Konferencijos", "name": "Pramanyta konferencija", "qty": 4, "net": 900, "vat": 0, "price": 900.0, "note": "", "done": false, "order": 2}'),
('plan', '2030-01', '{"year": 2030, "group": "Mokymai", "name": "Pramanyti baigiamieji mokymai", "qty": 1, "net": 9000, "vat": 21, "price": 10890.0, "note": "", "done": false, "order": 1}'),
('plan', '2030-02', '{"year": 2030, "group": "Projekto viešinimas", "name": "Pramanytas baigiamasis renginys", "qty": 1, "net": 5000, "vat": 21, "price": 6050.0, "note": "", "done": false, "order": 2}'),
('items', 'demo-01', '{"planId": "2027-01", "name": "Instruktoriaus paslaugos", "qty": 2, "kits": 1, "net": 2500, "vat": 21, "price": 3025.0, "status": "Detalizuota", "note": "", "offers": [{"vendor": "UAB „Pavyzdys“", "url": "", "net": 2500, "vat": 21, "price": 3025.0}, {"vendor": "UAB „Bandomasis tiekėjas“", "url": "", "net": 2700, "vat": 21, "price": 3267.0}, {"vendor": "MB „Išgalvota įranga“", "url": "", "net": 2450, "vat": 21, "price": 2964.5}], "order": 1}'),
('items', 'demo-02', '{"planId": "2027-01", "name": "Mokymų vietos nuoma", "qty": 2, "kits": 1, "net": 900, "vat": 21, "price": 1089.0, "status": "Kainų apklausa", "note": "", "offers": [{"vendor": "UAB „Demo prekyba“", "url": "", "net": 900, "vat": 21, "price": 1089.0}, {"vendor": "UAB „Pavyzdys“", "url": "", "net": null, "vat": 21, "price": null, "ask": "asked", "askedOn": "2026-12-01", "askNote": "Pažadėjo atsakyti"}], "order": 2}'),
('items', 'demo-03', '{"planId": "2027-02", "name": "Palapinė, 30 m²", "qty": 4, "kits": 1, "net": 2600, "vat": 21, "price": 3146.0, "status": "Pirkimas inicijuotas", "note": "", "offers": [{"vendor": "UAB „Pavyzdys“", "url": "", "net": 2600, "vat": 21, "price": 3146.0}, {"vendor": "MB „Išgalvota įranga“", "url": "", "net": 2550, "vat": 21, "price": 3085.5}, {"vendor": "UAB „Demo prekyba“", "url": "", "net": 2800, "vat": 21, "price": 3388.0}], "order": 3}'),
('items', 'demo-04', '{"planId": "2027-02", "name": "Palapinės grindys", "qty": 4, "kits": 1, "net": 650, "vat": 21, "price": 786.5, "status": "Planuojama", "note": "Kartu su palapinėmis plano suma viršijama", "offers": [{"vendor": "MB „Išgalvota įranga“", "url": "", "net": 650, "vat": 21, "price": 786.5}, {"vendor": "UAB „Bandomasis tiekėjas“", "url": "", "net": null, "vat": 21, "price": null, "ask": "need", "askedOn": "", "askNote": ""}], "order": 4}'),
('items', 'demo-05', '{"planId": "2027-03", "name": "Kuprinė", "qty": 1, "kits": 20, "net": 60, "vat": 21, "price": 72.6, "status": "Įsigyta", "note": "", "offers": [{"vendor": "UAB „Pavyzdys“", "url": "", "net": 60, "vat": 21, "price": 72.6}, {"vendor": "UAB „Bandomasis tiekėjas“", "url": "", "net": 58, "vat": 21, "price": 70.18}, {"vendor": "UAB „Demo prekyba“", "url": "", "net": 64, "vat": 21, "price": 77.44}], "order": 5}'),
('items', 'demo-06', '{"planId": "2027-03", "name": "Žibintuvėlis", "qty": 1, "kits": 20, "net": 25, "vat": 21, "price": 30.25, "status": "Kainų apklausa", "note": "", "offers": [{"vendor": "UAB „Bandomasis tiekėjas“", "url": "", "net": 25, "vat": 21, "price": 30.25}, {"vendor": "MB „Išgalvota įranga“", "url": "", "net": null, "vat": 21, "price": null, "ask": "got", "askedOn": "2026-12-10", "askNote": "Kainą atsiuntė laišku"}], "order": 6}'),
('items', 'demo-07', '{"planId": "2027-04", "name": "Skrydžio bilietas", "qty": 10, "kits": 1, "net": 280, "vat": 0, "price": 280.0, "status": "Planuojama", "note": "", "offers": [], "order": 7}'),
('items', 'demo-08', '{"planId": "2027-05", "name": "Lankstinukų spausdinimas", "qty": 500, "kits": 1, "net": 1, "vat": 21, "price": 1.21, "status": "Įsigyta", "note": "", "offers": [{"vendor": "UAB „Pavyzdys“", "url": "", "net": 1, "vat": 21, "price": 1.21}, {"vendor": "UAB „Bandomasis tiekėjas“", "url": "", "net": 1.1, "vat": 21, "price": 1.33}, {"vendor": "UAB „Demo prekyba“", "url": "", "net": 1.15, "vat": 21, "price": 1.39}], "order": 8}'),
('items', 'demo-09', '{"planId": "2028-01", "name": "Generatorius, 5 kW", "qty": 3, "kits": 1, "net": 2200, "vat": 21, "price": 2662.0, "status": "Kainų apklausa", "note": "", "offers": [{"vendor": "MB „Išgalvota įranga“", "url": "", "net": 2200, "vat": 21, "price": 2662.0}, {"vendor": "UAB „Demo prekyba“", "url": "", "net": 2350, "vat": 21, "price": 2843.5}], "order": 9}'),
('items', 'demo-10', '{"planId": "2028-02", "name": "Pratybų maitinimas", "qty": 60, "kits": 1, "net": 45, "vat": 21, "price": 54.45, "status": "Planuojama", "note": "", "offers": [{"vendor": "UAB „Bandomasis tiekėjas“", "url": "", "net": null, "vat": 21, "price": null, "ask": "need", "askedOn": "", "askNote": ""}], "order": 10}'),
('items', 'demo-11', '{"planId": "2029-01", "name": "Vandens filtras", "qty": 2, "kits": 1, "net": null, "vat": 21, "price": null, "status": "Planuojama", "note": "", "offers": [{"vendor": "UAB „Pavyzdys“", "url": "", "net": 3100, "vat": 21, "price": 3751.0}, {"vendor": "MB „Išgalvota įranga“", "url": "", "net": 2950, "vat": 21, "price": 3569.5}], "order": 11}'),
('years', '2027', '{"alloc": 45000, "note": "Pramanyta suma"}'),
('years', '2028', '{"alloc": 46000, "note": "Pramanyta suma"}'),
('years', '2029', '{"alloc": 25000, "note": "Pramanyta suma"}'),
('years', '2030', '{"alloc": 16000, "note": "Pramanyta suma"}');
delete from public.history where true;
commit;
