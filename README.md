# LEMT-NOR-projektas

EMT projekto biudžeto aplikacija.

Metų plano, detalizacijos ir tiekėjų pasiūlymų aplikacija. Puslapis veikia „GitHub Pages“, duomenys laikomi „Supabase“ duomenų bazėje ir matomi tik prisijungusiems, administratoriaus patvirtintiems žmonėms.

**Šioje repozitorijoje yra tik programos kodas. Nekelkite čia duomenų failų (JSON, Excel, CSV): repozitorija vieša.**

## Paleidimas (vieną kartą)

1. **Duomenų bazė.** [supabase.com](https://supabase.com) sukurkite nemokamą projektą (regionas – ES, pvz., Frankfurt).
2. **Lentelės ir teisės.** „SQL Editor“ → „New query“ → įklijuokite visą `setup.sql` → „Run“.
3. **Registracija.** „Authentication“ → „Sign In / Providers“ → „Email“ → išjunkite „Confirm email“ → „Save“. Nemokamame plane patvirtinimo laiškai kolegoms nesiunčiami, todėl žmones tvirtina administratorius pačioje aplikacijoje.
4. **Raktai.** „Project Settings“ → „API Keys“: į `config.js` įrašykite projekto adresą (`https://….supabase.co`) ir „publishable“ (arba „anon“) raktą. Šie du viešai matomi ir tam skirti. „secret“ ir „service_role“ raktų niekur nekelkite.
5. **Puslapis.** GitHub: „Settings“ → „Pages“ → „Deploy from a branch“ → `main`, `/ (root)` → „Save“.
6. **Iškart užsiregistruokite patys.** Pirmasis užsiregistravęs žmogus tampa administratoriumi, todėl nuorodą kolegoms siųskite tik po to.
7. **Duomenys.** „Eksportuoti“ → „Įkelti atsarginę kopiją“ → pasirinkite duomenų failą.

## Kolegų pridėjimas

Nusiųskite puslapio nuorodą. Kolega užsiregistruoja, o jūs skiltyje „Komanda“ suteikiate teisę: tik žiūri, pildo ir keičia arba administratorius. Kadangi el. paštas netikrinamas, prieš tvirtindami pasiklauskite, ar registravosi tikrai jis.

## Priežiūra

- Nemokamas „Supabase“ projektas po savaitės be naudojimo sustabdomas (duomenys lieka). Paleidžiama „Supabase“ skydelyje: „Resume project“.
- Nemokamame plane automatinių atsarginių kopijų nėra. Bent kartą per savaitę: „Eksportuoti“ → „Atsarginė kopija (JSON)“.
- Pamirštas slaptažodis: „Supabase“ → „Authentication“ → „Users“ → ištrinkite naudotoją, tada jis užsiregistruoja iš naujo. Įrašai nedingsta. Prieš trindami savo paskyrą, kitam žmogui suteikite administratoriaus teisę.

## Failai

`index.html`, `app.css`, `app.js` – sąsaja; `backend.js` – ryšys su duomenų baze; `setup.sql` – lentelės ir prieigos taisyklės; `lib/` – supabase-js 2.121.0, ExcelJS 4.4.0, Hanken Grotesk šriftas (licencijos `lib/LICENSES.txt`).
