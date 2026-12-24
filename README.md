# EMT biudžeto programos DEMO

**Tai bandomoji versija: https://demo.emtmanager.com.** Čia kuriamos ir bandomos naujos funkcijos. Visi duomenys pramanyti. Tikroji programa ir jos duomenų bazė yra atskirai, DEMO prie jų nesijungia.

- **Nesujunkite šios šakos su tikrosios programos `main` ištisai.** Tarp jų visada skiriasi: `config.js`, `index.html` eilutė su `connect-src` (leidžia jungtis tik prie DEMO bazės), `CNAME` (domenas) ir leidžiamas adresas faile `supabase/functions/team/index.ts`. Perkeliant patvirtintą funkciją, šių vietų nekeisti.
- **Pradinius pramanytus duomenis** įrašo `demo/pradiniai-duomenys.sql`. Paleidus dar kartą, visi DEMO įrašai ir istorija ištrinami ir įrašomi iš naujo, paskyros lieka.
- **Juosta „DEMO“** rodoma, kai `config.js` faile yra `demo: true` (`demo.js`).

Toliau – bendras programos aprašas.

# LEMT-NOR-projektas

EMT projekto biudžeto aplikacija.

Metų plano, detalizacijos ir tiekėjų pasiūlymų aplikacija. Puslapis veikia „GitHub Pages“, duomenys laikomi „Supabase“ duomenų bazėje ir matomi tik žmonėms, kuriems administratorius sukūrė paskyrą.

**Šioje repozitorijoje yra tik programos kodas. Nekelkite čia duomenų failų (JSON, Excel, CSV): repozitorija vieša.**

## Paleidimas (vieną kartą)

1. **Duomenų bazė.** „Supabase“ projekte paleiskite `setup.sql` („SQL Editor“).
2. **Paskyrų funkcija.** Įdiekite `supabase/functions/team` pavadinimu `team`, išjungę „Verify JWT“ (funkcija prieigą tikrina pati).
3. **Raktai.** Į `config.js` įrašykite projekto adresą ir „publishable“ raktą. „secret“ ir „service_role“ raktų niekur nekelkite.
4. **Puslapis.** GitHub: „Settings“ → „Pages“ → „Deploy from a branch“ → `main`, `/ (root)`.
5. **Pirmasis administratorius.** Sugalvokite ilgą atsitiktinį kodą ir „SQL Editor“ įrašykite jo maišą: `insert into public.setup_codes values (encode(sha256('KODAS'), 'hex'));`. Tada atidarykite puslapį su `#pradzia` gale ir sukurkite paskyrą. Kodas veikia vieną kartą.

## Paskyros ir rolės

Administratorius skiltyje „Komanda“ sukuria paskyrą (vartotojo vardas ir rolė) ir perduoda kolegai laikiną slaptažodį. Prisijungęs pirmą kartą žmogus susikuria savo. Savarankiškos registracijos nėra, el. paštas nenaudojamas.

| Rolė | Mato ir eksportuoja | Pildo, trina, atkuria | Kuria paskyras, keičia roles |
|---|---|---|---|
| Tik žiūri | taip | ne | ne |
| Pildo ir keičia | taip | taip | ne |
| Administratorius | taip | taip | taip |

Roles tikrina duomenų bazė, ne tik puslapis.

## Priežiūra

- Nemokamas „Supabase“ projektas po savaitės be naudojimo sustabdomas (duomenys lieka). Paleidžiama „Supabase“ skydelyje: „Resume project“.
- Nemokamame plane automatinių atsarginių kopijų nėra. Bent kartą per savaitę: „Failai“ → „Atsisiųsti atsarginę kopiją (JSON)“.
- Pamirštas slaptažodis: „Komanda“ → „Naujas slaptažodis“. Turėkite bent du administratorius, kad vienas galėtų padėti kitam.

## Instrukcija

Mygtukas „Instrukcija“ atidaro `instrukcija.pdf`. Atnaujinus PDF, `index.html` faile padidinkite `instrukcija.pdf?v=…` skaičių, kad naršyklės neberodytų senos versijos.

## Apžvalga

„Pinigų kelias“ skirsto numatomas išlaidas į penkis etapus: liko detalizuoti, renkamos kainos, paruošta pirkti (prekė turi tris tiekėjų kainas), perkama (statusas „Pirkimas inicijuotas“) ir įsigyta. „Ką daryti dabar“ rodo laukiančius darbus, nuorodos atidaro tų pačių įrašų sąrašą. Pasirinkus visus metus rodoma lentelė pagal grupes ir metus, pasirinkus vienus – biudžetas pagal grupes.

## Kainos ir PVM

Įvedama kaina be PVM arba su PVM ir tarifas (21 % arba 0 %), kita kaina apskaičiuojama. Biudžetas, rezervas ir geriausias pasiūlymas skaičiuojami su PVM. Senesnių įrašų kainos laikomos kainomis su PVM, kol tarifas nenurodytas.

## Plano eilučių tvarka

„Planas“ → „Keisti tvarką“: eilutės tempiamos arba perkeliamos rodyklėmis tų pačių metų viduje. Tvarka bendra visai komandai ir naudojama visuose sąrašuose bei eksportuose. Eilučių numeriai (ID) nesikeičia.

## Prekės kopijavimas

„Kopijuoti“ prie prekės nukopijuoja ją į vieną ar kelias kitas plano eilutes, kiekvienoje galima nurodyti kitą kiekį. Kopijos statusas „Planuojama“. Kopijuojant tais pačiais metais užklausų būsenos išlieka, į kitus metus – pradedamos iš naujo. Vėliau kopijos viena nuo kitos nepriklauso.

## Kainos užklausa

Prie kiekvieno tiekėjo žymima užklausos būsena (nereikia, reikia susisiekti, laukiama atsakymo, atsakymas gautas), susisiekimo data (neprivaloma) ir pastabos. Prekių sąraše matomos visų prekės tiekėjų užklausos, jas galima keisti neatidarius prekės ir filtruoti. Kopijuojant į kitus metus užklausos pradedamos iš naujo.

## Excel importas

„Failai“ → „Įkelti Excel“. Tinka iš aplikacijos atsisiųstas failas ir ankstesnis plano bei detalizacijos Excel. Prieš įrašant parodoma, kas nauja, kas papildoma ir kas būtų perrašyta.

## Repozitorijos failai

`index.html`, `app.css`, `app.js` – sąsaja; `backend.js` – ryšys su duomenų baze; `import.js` – Excel skaitymas ir palyginimas; `setup.sql` – lentelės ir prieigos taisyklės; `supabase/functions/team` – paskyrų kūrimas; `lib/` – supabase-js 2.121.0, ExcelJS 4.4.0, fflate 0.8.4, Hanken Grotesk šriftas (licencijos `lib/LICENSES.txt`).
