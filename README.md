# WebTopo – bezpapierové mapovanie jaskýň v prehliadači

Webová aplikácia (PWA) v štýle PocketTopo pre Android. Priamo cez Bluetooth zbiera merania z prístroja, ťah rozpozná z 3 zhodných meraní, kreslí sa v nej pôdorys a rozvinutý rez a exportuje do Therionu. Po prvom otvorení funguje offline.

## Čo treba

- **Android + Chrome 138 alebo novší.** Klasický Bluetooth (DistoX2) ide cez Web Serial a BLE prístroje cez Web Bluetooth.
- **iPhone nefunguje,** lebo Safari nemá ani Web Serial, ani Web Bluetooth.
- Stránka musí bežať na **HTTPS** (napr. GitHub Pages), inak prehliadač Bluetooth nepovolí.

## Nasadenie na GitHub Pages

1. Vytvor repozitár (napr. `webtopo`) a nahraj doň obsah tohto priečinka: `index.html`, `sw.js`, `manifest.webmanifest`, `icon-*.png`. Priečinok `vyvoj/` je voliteľný.
2. Otvor Settings → Pages → *Deploy from a branch* → `main` / root.
3. Na telefóne otvor `https://<meno>.github.io/webtopo/` v Chrome a cez ⋮ → **Pridať na plochu** ju nainštaluj ako appku.
4. Pri novej verzii stačí nahrať nový `index.html` a `sw.js`. Appka sa aktualizuje pri najbližšom otvorení so signálom.

## Prístroje

| Prístroj | Spojenie | Poznámka |
|---|---|---|
| DistoX2 / DistoX | klasický BT (SPP) → Web Serial | najprv spárovať v Nastaveniach Androidu (PIN 0000) |
| DistoX BLE | BLE (Nordic UART) | nepárovať v systéme |
| SAP6 / DiscoX | BLE (caveble) | |
| SAP5 | BLE sériový most | |
| BRIC4 / BRIC5 | BLE | ako TopoDroid: meranie → metadáta → chyby; opakované merania sa ignorujú, zámer s varovaním prístroja sa zapíše a ohlási, nulová dĺžka sa vynechá |
| Cavway X1 | BLE (Nordic UART) | nepárovať v systéme; kalibrácia v prístroji alebo v TopoDroide |
| Iný BLE | BLE | protokol sa zistí podľa služieb |
| Simulátor | – | na vyskúšanie bez prístroja |

**PIN pri DistoX2:** Chrome otvára Bluetooth sériový port vždy so zabezpečením (`ConnectToService` v Chromiu, v Androide `createRfcommSocketToServiceRecord`), takže Android si po vypnutí DistoX alebo výpadku spojenia môže znova vypýtať PIN 0000. TopoDroid sa predvolene pripája bez zabezpečenia (nastavenie Socket = insecure, `createInsecureRfcommSocketToServiceRecord`) a jeho príručka to odporúča práve vtedy, keď si prístroj stále pýta PIN. Automatické zadanie PIN (TopoDroid `PairingRequest`, skryté `setPin`) je tiež len pre natívne appky. Web Serial ani jedno z toho neponúka. Keď je appka na pozadí, o spojenie sa nepokúša (žiadosť o PIN by vyskočila nad inou appkou) a pripojí sa hneď po návrate. Appka preto počas spojenia nedá zhasnúť obrazovke (dá sa vypnúť v Nastaveniach), aby spojenie nevypadlo a DistoX sa nevypol. Neúspešné pokusy o pripojenie opakuje po 4, 8, 16 a potom 30 s. Prístroj sa vyberá zo zoznamu len prvýkrát (alebo cez „Iný prístroj“). Potom sa appka pripája sama bez okna výberu, po výpadku aj po spustení; „Odpojiť“ automatické pripájanie vypne. Každý paket sa potvrdí (ACK). Ak spojenie vypadne, appka sa skúša znovu pripojiť každé 4 s a prístroj medzitým drží neodoslané merania v pamäti. Prístroj → **Denník komunikácie** ukazuje surové pakety v hex, čo pomôže pri ladení so skutočným prístrojom.

**Nebolo odskúšané so skutočným prístrojom.** Protokoly sú prevzaté zo zdrojových kódov SexyTopo a TopoDroid a overené na ich testovacích paketoch. Komunikácia bola testovaná s falošným DistoX2, DistoX BLE a Cavway X1 v Chrome. Prvá vec na skúšku je DistoX2 cez Web Serial na Androide. Ak sa v zozname neobjaví, zaškrtni „Ukázať všetky sériové zariadenia“.

## Kalibrácia DistoX

Menu → **Kalibrácia DistoX** (alebo Prístroj → Kalibrácia…). Funguje s DistoX2 / DistoX cez klasický Bluetooth (Web Serial), s DistoX BLE (Web Bluetooth) a so simulátorom.

- **Zapnúť CAL** pošle príkaz 0x31 a na displeji DistoX sa objaví CAL. Každé kalibračné meranie (surové hodnoty akcelerometra G a magnetometra M) sa hneď uloží v telefóne. Okno ukazuje, ktorý smer a natočenie ide ďalej.
- 56 meraní podľa návodu DistoX: 14 smerov, každý 4× (displej hore, vpravo, dole, vľavo). Prvé 4 smery presne vodorovne na ten istý bod, potom zvislo hore, zvislo dole a 8 rohov kocky. Mimo budov a kovov, po každej výmene batérie znova.
- **Vypočítať:** algoritmus Beata Heeba, lineárny alebo nelineárny (DistoX2 s firmvérom 2.3+; firmvér appka prečíta). Ukáže kvalitu (má byť pod 0,5), odchýlku každého merania od jeho sady a pokrytie smerov. Ťuknutie na riadok meranie vypne alebo zapne.
- **Zapísať do DistoX:** vypne CAL, prečíta a uloží pôvodné koeficienty, zapíše 52 bajtov od adresy 0x8010 a overí ich spätným čítaním. **Vrátiť pôvodné koeficienty** ich zapíše späť (aj pri predchádzajúcich kalibráciách).
- **Export CSV:** surové merania (gx, gy, gz, mx, my, mz).
- **Cavway X1** podľa TopoDroidu (CavwayProtocol, CavwayData, CavwayComm): Nordic UART, jeden 64-bajtový paket v notifikácii. Bajt 0: 0x01 zámer, 0x02 kalibrácia. Dĺžka = (b2·65536 + b4b3) / 1000 m, azimut = b6b5·360/65536, sklon = b8b7 so znamienkom ·360/65536, natočenie = b10b9·360/65536, čas b17–b20. Potvrdenie je rámec `data:` s bajtom b1 | 0x55, opakovaný paket sa nepotvrdzuje ani nezapisuje. Sken profilu (bity 5–6 bajtu b1) sa zapisuje ako bočné zámery, ktoré sa nespájajú do ťahu. Chyba senzorov (b45–b53) sa ohlási. Kalibrácia Cavway (dva senzory, 32-bitové surové dáta) v appke nie je.
- **DistoX BLE** podľa TopoDroidu (DistoXBLEComm, DistoXBLEProtocol): príkazy v rámci `data:` dĺžka … CRLF, kalibračné meranie príde v jednej notifikácii `0x02` + paket G + paket M a potvrdí sa raz. Pamäť sa číta príkazom `0x3d` a zapisuje `0x3e`: firmvér na 0xE000, stav na 0xC044 (bit 0x20 = CAL, appka ho po zapnutí a vypnutí prečíta), koeficienty 52 bajtov naraz od 0x8010. Ak by 52 bajtov neprešlo (malé MTU), appka skúsi po 4 bajtoch. Nelineárnu kalibráciu pri DistoX BLE appka sama nezapína.

Algoritmus je prepis CalibAlgorithm.java zo SexyTopo do JavaScriptu (preklad Heebovho C# kódu z PocketTopo, GPL-3.0). Kódovanie koeficientov sa zhoduje s TopoDroidom a SexyTopom, protokol (0x31/0x30, pakety 0x02/0x03, pamäť 0x38/0x39) so SexyTopom, TopoDroidom a malc0/distox. Overenie: na surových dátach z testov SexyTopo dáva prepis tie isté lineárne koeficienty bajt po bajte a rovnaký počet iterácií ako pôvodný Java kód. Nelineárne koeficienty sa líšia najviac o 1 v poslednom mieste (Java počíta vo float). Kvalita 0,603272 / 0,577586 je zhodná s hodnotami z PocketTopo, ktoré uvádza test SexyTopo. Simulovaný prístroj so známou chybou senzorov sa skalibruje na 0,15°. So skutočným DistoX to zatiaľ odskúšané nebolo – pred prvým zápisom si urob Export CSV a skontroluj výsledok meraním toho istého bodu pri 4 natočeniach.

## Spojené merania

- **Bod napojenia** (Vlastnosti merania): ktorákoľvek stanica merania, ktorou sa napája na iné meranie alebo na model v Lochu. Patrí k nej aj GPS. Pri Novom meraní je ním prvá stanica. Ak meranie začne inou stanicou (napr. pd22 namiesto predvolenej 1), bodom napojenia sa stane sama a kresba ostane na mieste.
- **Napojené na** (Vlastnosti merania aj Nové meranie): vyber meranie a jeho stanicu, predvolene poslednú, alebo bod modelu v Lochu. Je to to isté napojenie, ktoré používa Loch.
- **Ďalšie spojenia (slučky)** vo Vlastnostiach merania: stanica tohto merania = stanica iného merania, napríklad keď sa polygón vráti do zameranej chodby.
- **3D náhľad** ukáže aktuálne meranie a všetky s ním spojené, aj cez ďalšie merania. Ostatné sú fialové, spojenia majú tyrkysový krúžok. Prepínač „✓ N spojené merania“ ich skryje alebo ukáže.
- Polohy sa **nevyrovnávajú**: meranie sa posunie podľa prvého spojenia, ďalšie spojenie ukáže **uzáver** (červená prerušovaná čiara s dĺžkou, pod prepínačom text `uzáver 3@B = 1@A: 0.42 m`). Kresba vo WebTopo ostane tak, ako bola nakreslená.
- **Export** (Menu → Export), keď je spojených viac meraní:
  - **Balík spojených meraní (.zip)**: každé meranie vo vlastnom priečinku (ako samostatný balík), hlavný súbor celku s `input`, `equate` a mapami pôdorysu a rezu, `thconfig` celku.
  - **Therion – spojené merania (.th)**: centreline všetkých meraní v jednom súbore (každé ako `survey`), spojenia ako `equate`.
- Therion slučku vyrovná a kresbu (scrapy v .th2) pretvaruje podľa vyrovnaných staníc. Overené s Therionom 6.2: uzáver aj jeho zložky X, Y, Z v zozname chýb slučiek sa zhodujú s WebTopo.
- Premenovanie stanice opraví aj spojenia iných meraní, ktoré na ňu ukazujú.
- Loch kreslí merania podľa napojenia bodu napojenia, ďalšie spojenia (slučky) nepoužíva.

## Loch: merania v 3D modeli

Menu → **Zobraz v 3D v Lochu** otvorí [loch.js](https://pavel-herich.github.io/loch.js/) s kartou meraní. Je to obyčajný odkaz, prehliadač ho preto neblokuje. Ak je Loch už otvorený, prepne sa naň.

- WebTopo po každom zámere uloží do úložiska prehliadača (`webtopo.live`) **všetky merania**. Loch beží na tej istej adrese pavel-herich.github.io, prečíta ich a hneď prekreslí v otvorenom modeli. Funguje to na tom istom telefóne v tom istom Chrome.
- Každé meranie sa napojí bodom napojenia:
  - na **bod modelu** (`25@hlavna`),
  - na **stanicu iného merania WebTopo**, napríklad keď druhý deň pokračuje z konca prvého. Vyberá sa zo zoznamu (meranie → stanica) a ukladá ako `webtopo:<id merania>:<stanica>`, takže premenovanie merania spojenie nepokazí. Starší zápis `12@Prvý deň` funguje ďalej. Nadväzujúce meranie sa posunie spolu s prvým;
  - alebo podľa **GPS bodu napojenia**, ak nie je napojené na bod.
- Napojenie sa zadáva pri založení merania alebo vo Vlastnostiach merania (bod modelu v Lochu cez voľbu „bod modelu v Lochu…“). V Lochu sa dá vybrať aj ťuknutím: karta WebTopo surveys → Attach… a ťuknúť na stanicu modelu alebo iného merania, prípadne **Attach by GPS**.
- Meranie otvorené vo WebTopo je v Lochu ružové s názvami staníc, ostatné sú fialové s názvom pri začiatku. Karta ukáže pri každom, kde je napojené, alebo prečo nie je nakreslené. Tlačidlom **Hide / Show** pri meraní ho skryješ alebo zobrazíš, **Hide all / Show all** skryje alebo zobrazí všetky. Skryté meranie ďalej drží merania, ktoré sú naň napojené.
- Azimuty Loch otočí ako Therion: deklinácia z WebTopo, ak je zadaná, inak WMM2025 pre miesto a dátum, plus zbiehavosť meridiánov S-JTSK.

## GPS bodu napojenia

Pri **Novom meraní** aj vo **Vlastnostiach merania** je tlačidlo **Odčítať GPS**. Poloha telefónu sa číta opakovane, kým nestlačíš Hotovo, a ostane najpresnejšia.

- Ukladá sa v medzinárodnom systéme **WGS 84**: zemepisná šírka a dĺžka, presnosť a výška. Android dáva výšku nad elipsoidom, WebTopo ju prepočíta na výšku nad morom geoidom EGM96 (tá istá tabuľka ako v Lochu, od Bpv sa líši oveľa menej, než je chyba výšky z GPS).
- GPS patrí k bodu napojenia (stanica sa uloží spolu s polohou a ukáže sa pri nej). Loch z neho vypočíta S-JTSK a meranie tam napojí, ak nemá napojenie na bod. Výšku vezme z terénu, ak je v Lochu načítaný, inak z GPS. Napojenie na bod v jaskyni má prednosť.
- **Fix pre Therion z GPS:** odčítaná GPS sa zapíše aj do tabuľky Pevný bod (fix) vo Vlastnostiach merania: súradnicový systém WGS 84 (`cs long-lat`), zemepisná dĺžka, šírka a výška nad morom. Pri novom meraní sa fix vytvorí sám, ak nie je vyplnené Napojenie. Do .th ide ako `centreline` / `cs long-lat` / `fix 1 dĺžka šírka výška`. Ak meranie v Therione napájaš na existujúci polygón, fix vymaž (tlačidlo Vymazať fix): GPS z telefónu má presnosť niekoľko metrov. Ručný fix môže byť aj v S-JTSK (`cs EPSG:5514`) alebo bez súradnicového systému. Bez fixu ide GPS do .th len ako zakomentovaný návrh. Export PocketTopo .txt fix v stupňoch vynechá (formát nepozná súradnicový systém).
- Dvojité ťuknutie (panel nástrojov, tabuľka) stránku nezväčší (`touch-action: manipulation`).

## Práca v jaskyni

- Hore je len názov merania a prístroj. Tabuľka má stĺpce ako zápisník a PocketTopo: **Od, Do, Azimut, Sklon, Dĺžka**.
- **Panel tabuľky** nad záložkami: vľavo **+ riadok** a **Meranie** (Vlastnosti merania), vpravo **↶ späť** a **↷ tam** pre dáta, na tých istých miestach ako terčík a celé v náčrte. V pôdoryse a reze sú ↶ späť a ↷ tam vľavo hore, bez pozadia; ťuknúť sa dá len do tesného kruhu okolo ikony, aby nezavadzali kresleniu. Čo kde vrátiš:
  - **len v tabuľke**: pridanie riadku (aj meraním z prístroja), zmena hodnôt, vymazanie, rozdelenie a zlúčenie zámerov;
  - **v tabuľke aj v pôdoryse a reze**: zmena rozvinutia, otočenie ťahu (Od ↔ Do), premenovanie stanice, pokračovanie z iného bodu, nový scrap;
  - **len v tom náčrte**: kresba.
  Kroky majú spoločné poradie, ale každý si pamätá len to, čo zmenil. Starší krok sa preto dá vrátiť aj vtedy, keď po ňom pribudol iný (napr. rozvinutie v reze po úprave dĺžky v tabuľke), a novší ostane. Premenovanie sa vracia opačným premenovaním, takže pôvodný názov dostanú aj zámery pridané po ňom.
- Pri písaní v tabuľke otvorená klávesnica rozloženie nemení (na výšku ostane na výšku), panel a záložky prekryje.
- **Úprava hodnoty v tabuľke:** dvojité ťuknutie na hodnotu, alebo dlhé podržanie (po zavibrovaní sa pole otvorí, keď zdvihneš prst). Pole leží nad bunkou a na úzkej obrazovke prekryje časť susednej hodnoty; stĺpce ani riadky sa nepohnú. Funguje aj vtedy, keď sa práve upravuje iná bunka: fokus prejde rovno z poľa do poľa, klávesnica sa nezatvorí a predchádzajúca hodnota sa zapíše. Jedno ťuknutie na inú hodnotu úpravu o chvíľu ukončí. Počas úpravy sa tabuľka na koniec neposúva: upravovaný riadok ostane na mieste aj pri zmene výšky klávesnice (iný stĺpec, iná klávesnica) a posunie sa len vtedy, keď by bol pod klávesnicou, a len o toľko, aby ho bolo vidieť. Pole sa ukazuje len posunom tabuľky (nie celej stránky) a panely dole sa ukážu až po úplnom zatvorení klávesnice. Po potvrdení a zatvorení klávesnice tabuľka stojí: upravený riadok ostane na mieste a pri úprave na konci sa pod tabuľkou nechá voľné miesto, ktoré zmizne pri posune hore alebo pri novom zámere.
- **Natívne dlhé podržanie** telefónu (ponuka, výber textu) je vypnuté všade okrem textových polí; v tabuľke a náčrte má dlhé podržanie vlastnú funkciu.
- **+ riadok** pridá na koniec tabuľky prázdny riadok na ručný zápis (Do, Azimut, Sklon, Dĺžka); keď má azimut, sklon a dĺžku, pridá sa sám (Ďalej alebo Enter na klávesnici, odchod z riadku alebo 2 s bez písania; + sa vtedy zafarbí), tlačidlo + ho pridá hneď. Kurzor potom skočí do azimutu nového riadku. Koniec tabuľky ostane vidieť pri otvorení aj zatvorení klávesnice; keď Android po potvrdení klávesnicu zavrie, riadok ostane a ťuknutím do azimutu pokračuješ. Prázdny riadok po odchode zmizne. Číslo stanice v ňom je aktuálna stanica: ťuknutím zmeníš ju aj názov ďalšej (ide to aj cez bod v náčrte). Šípka ›/‹ na konci je smer nového ťahu v reze. Nové meranie začína bodom **1**, ďalej 2, 3… Odbočka zo staršej stanice dostane ďalšie voľné číslo; pri názvoch so sériou (1.3) začne novú sériu (2.1).
- **Menu riadku ťahu** (šípka na konci riadku): vybraný je bod zo stĺpca **Od**, na bod **Do** sa dá prepnúť. Pokračovať, Premenovať a Všetko odtiaľ platia pre vybraný bod. Pri meraní dozadu (pd23 → pd22, pd23 je nový bod) je to hneď správny bod; pri meraní dopredu (1 → 2) treba na pokračovanie z 2 prepnúť na Do.
- Každý zámer ide z aktuálnej stanice. **3 zhodné zámery** (±5 cm, ±1,7°) = ťah a aktuálnou stanicou sa stane Do. Štvrtý zhodný zámer ťah len spresní. Tolerancie a počet zámerov (2/3/vypnuté) sú v Nastaveniach.
- **Denivelácia** (rozdiel najvyššej a najnižšej stanice) je v 3D náhľade, v zozname meraní a v Menu, tam aj s najvyšším a najnižším miestom voči bodu napojenia. Dvojšípka je kreslená čiarou v hrúbke písma, nie znakom ↕ (v Androide by mohol byť ako emoji).
- Záložky sú ikony: **123** (tabuľka zámerov), Pôdorys, Rozvinutý rez a **3D náhľad**. **Na šírku** ostane horná lišta hore, nástroje náčrtu (pero, posun, guma, priblíženie…) v jednom stĺpci a záložky idú do zvislých stĺpcov na strane, kde je spodok telefónu. V rozvinutom reze sú stanice krúžky s malou dierkou (v pôdoryse plné). Popis scrapu je vpravo hore (v reze nad nápisom rozvinutý rez, v pôdoryse vedľa severky), aby neprekrýval tlačidlá vľavo hore. Rozhoduje natočenie telefónu, nie tvar okna, takže pri zatváraní klávesnice panely na bok neodskočia.
- **Poznámky a foto:**
  - dlhé podržanie na ploche náčrtu pridá na to miesto ikonku foto+ s popisom a/alebo fotkami (natívne podržanie telefónu je v náčrte vypnuté);
  - ikonka foto+ hore na ploche náčrtu (vedľa späť a tam): ďalší ťuk na miesto alebo na bod;
  - ťuk na bod: v hlavičke menu bodu je tá istá ikonka – poznámka a fotky k bodu bez polohy;
  - fotky sa ukladajú v plnej veľkosti v telefóne (IndexedDB) spolu s meraním; Odfotiť otvorí fotoaparát, Z galérie vyberie hotové;
  - miesto v náčrte je ukotvené k najbližšej stanici ako čiary, ťuk na ikonku ho otvorí (úprava, ďalšie fotky, vymazanie).
  - diktafón: Nahrať / ■ Stop v okne poznámky, nahrávka (webm/opus) sa uloží s poznámkou a dá sa prehrať; do Therionu ide súbor `_data/<bod>_<poradie>.webm` a komentár `# zvuk` v .th / .th2 (Therion nemá bod pre zvuk);
  - ikonka je bez rámika, pod ňou prvých 10 znakov popisu; má najviac 22 px, no nikdy nie viac ako 1 m v náčrte (pri bode 15 px a 0,7 m), takže pri oddialení sa zmenšuje s mapou.
- **Priečny rez:** ikonka rezu (zjednodušený rez chodbou s dnom a sedimentom) hore na ploche náčrtu vedľa späť a tam – dva ťuky cez chodbu určia čiaru rezu, tretí miesto, kam sa rez nakreslí. Na mieste rezu sa ukážu vonkajšie obrysy náčrtu (čiary ľubovoľnej farby) pretnuté čiarou rezu: v pôdoryse šírka, v rozvinutom reze výška. Ak čiara rezu ide do 1 m od bodu, ukáže sa aj bod a jeho pomocné zámery do 1,5 m na každú stranu od roviny rezu (premietnuté do rezu). V menu bodu je v hlavičke tá istá ikonka: rez bodu kolmo na chodbu (os medzi ťahom dnu a von, najbližšie steny z oboch strán), stačí jeden ťuk na miesto. Meno rezu je číslo najbližšieho bodu s písmenom a, b, c… (1303a, 1303b), jedinečné v meraní; je napísané len na začiatku čiary rezu (strana prvého ťuku) a v schéme rezu na tej istej strane (v pôdoryse vľavo, v reze hore alebo dole). Rez je ukotvený k najbližšej stanici; ťuk na rez ukáže šírku/výšku a dá sa vymazať. Obrys sa dokreslí perom.
- **Priečne rezy v Therione:** každý rez je samostatný scrap s menom rezu (`scrap 1303a -projection none`) v .th2 pôdorysu alebo rezu. V scrape mapy je čiara rezu (`line section` od prvého ťuku) a na mieste rezu `point … section -scrap 1303a` – Therion tam rez nakreslí. Obsah scrapu rezu: čiary náčrtu okolo miesta rezu (obrys dokreslený perom, uzavretý) ako `line wall`; ak tam nič nie je, aspoň rozsah z náčrtu ako tušená stena (`-subtype presumed -outline none`). Overené v Therione 6.2 bez varovaní.
- **Kreslenie:** hrúbka čiary = pero (tenké 1, stredné 2, hrubé 3) × 0,75 × priblíženie/40 bodov obrazovky, kde priblíženie je v px/m. Čiara hrubne s priblížením až po najväčšie (800 px/m: stredné 30 bodov); pod 24 px/m ostane rovnaká (stredné 0,9 bodu), aby nezmizla. Pero sa nastavuje v Nastaveniach a platí pre čiary nakreslené potom.
- **3D náhľad:** polygón farebne podľa výšky, bočné zámery sivo, stanice s názvami, aktuálna žltá. Ťahanie otáča okolo stredu obrazovky, dva prsty približujú a posúvajú a s posunom sa presúva aj stred otáčania. Dvojité ťuknutie na stanicu, ťah alebo bočný zámer ho plynulo presunie do stredu obrazovky a otáča sa okolo neho; ťuknutie mimo model len posunie obraz. Celé ukáže tlačidlo vpravo, aj po otvorení iného merania. Panel nad spodnou lištou ako v náčrte: vľavo Pôdorys a Bokom, vpravo +, −, vycentrovať na aktuálnu stanicu (priblíženie ostane, aj v náčrte) a celé (rovnaké ikony, poradie, miesta a rozostupy ako v náčrte). Mierka vľavo dole ako v náčrte (svetlá na tmavom), smery S, V a hore vpravo hore.
- Pri spustení sa na sekundu ukáže **WebTopo – A simple cave surveying tool**.
- V menu je voľba **Nezhasínať obrazovku**.
- **Ukladanie:** každá zmena (zámer, úprava, čiara náčrtu) sa hneď zapíše do pamäte prehliadača v telefóne (IndexedDB), pri odchode z appky ešte raz. Pád appky, vybitie či vypnutie telefónu dáta nezmažú; po otvorení sa načíta posledné meranie. Vymazanie údajov Chromu, odinštalovanie appky alebo strata telefónu áno – preto pravidelne Export (záloha .json sa dá načítať cez Import).

## Export a import

- **Balík pre Therion (.zip):**
  - `.th`: centreline, `data normal from to compass clino tape` (poradie ako v tabuľke), zámery ako `-`, `extend left/right`, dátum, tím, deklinácia a fix.
  - `_p.th2` / `_e.th2`: jeden súbor na projekciu, scrapy s bodmi staníc, mierkou v hlavičke (`-scale [0 0 787.402 0 0 0 10 0 m]`) a vloženým `.xvi` podkladom (náčrt, ťahy, zámery, mriežka 1 m) pre xtherion a PreTherion.
  - `.xvi` je v 78,74 jednotkách na meter, rovnako ako PocketTopo podklad. PreTherion z neho aj zo scrapov načíta mierku 0,0127 m na jednotku.
  - `_hlavny.th` a `.thconfig`: survey so vstupmi a mapami (scrapy cez `break`), stačí spustiť `therion <názov>.thconfig`.
  - `_pockettopo.txt`: rovnaký formát ako „Export Therion“ z PocketTopo, takže xtherion → Import PocketTopo funguje ako doteraz.
  - `.webtopo.json`: úplná záloha.
- **Poznámky a foto v Therione:** fotky idú do `_data/<najbližší bod>_<poradie>.jpg`. Popis k bodu ide len do .th ako `station 1303 "popis"` (fotky bodu ako komentár `# foto 1303: _data/1303_1.jpg`). Miesto v náčrte ide do .th2 ako `point … remark -align b -text "popis"` a nad ním `point … photo -attr foto "_data/…"` – Therion text kreslí cez symboly pod ním, preto je foto 0,8 m vyššie (overené v Therione 6.2). Balík pre Therion je zároveň záloha s fotkami: Import ho načíta ako nové meranie aj s fotkami.
- **Import:** PocketTopo `.txt` (Therion export, aj s náčrtom) a záloha `.json`. Binárny `.top` zatiaľ nie.
- **Import z TopoDroidu:**
  - archív `.zip` (TopoDroid → Export → Archív): nové meranie s údajmi zo `survey.sql` (dátum, tím, deklinácia – nezadaná 1080 ako 0, fix; poznámka `<meranie>.txt` a komentáre staníc do poznámky merania) a náčrtmi pôdorysu a rozvinutého rezu z `.tdr`. Ťah sa spojí z hlavného a ďalších zámerov (priemer, zámery ostanú v ťahu); zmazané, kontrolné, nepriradené a spätné zámery a rezy sa vynechajú.
  - samostatný náčrt `.tdr` (aj záloha `.tdr.bck`) do otvoreného merania s rovnakými stanicami; krok späť ho odstráni.
  - každá čiara sa ukotví k najbližšej stanici z náčrtu TopoDroidu (20 jednotiek = 1 m), takže sedí aj pri inom výpočte rozvinutia. Steny čierne, svahy a hrany hnedé, voda modrá, ostatné čiary sivé; značky (piesok, štrk, kvaple…) ako farebné bodky, popisy a fotky sa vynechajú.

Overenie: z importovaného vzorového súboru PocketTopo (Therion test `pocket-topo/Demo.txt`) sa vyexportoval balík a Therion 6 ho skompiloval. Skreslenie scrapov bolo 0,00 % priemer a 0,01 % maximum v pôdoryse aj v reze, takže polohy staníc v .th2 sedia s výpočtom Therionu. Stanice sedia s polohami z PocketTopo do 5 cm (rozdiel spôsobuje zaokrúhlenie dát v .txt).

## Vývoj (`vyvoj/`)

- `src/core.js`: protokoly, merania, geometria, exporty a importy (bez UI, testovateľné v Node).
- `src/app.js`, `src/index.html`: rozhranie.
- `tools/build.py`: zostaví jeden `index.html` s vloženým kódom a `sw.js` s novou verziou cache.
- `test/core.test.js` (`node test/core.test.js`): 51 testov jadra. Pakety DistoX, SAP6, BRIC a Cavway, ťahy a číslovanie staníc, rozvinutie, porovnanie s PocketTopo a Therionom, kalibrácia proti pôvodnému kódu (dáta v `test/fixtures/`), merania pre Loch (aj GPS), spojené merania a ich export.
- `test/ui_test.py`: 241 testov rozhrania v Chrome s falošným DistoX2, DistoX BLE (obidva aj s pamäťou pre kalibráciu) a Cavway X1 (Playwright). Spúšťa sa `python3 test/ui_test.py <dist> <out>`. Cesta k vzorovému `Demo.txt` je v skripte.

## Licencia

© 2026 Pavel Herich, Slovak Caves Administration / Slovak Speleological Society. Rovnaký údaj je na začiatku okna Menu → O programe.

GPL-3.0 (súbor `LICENSE`), lebo kalibrácia vychádza z kódu SexyTopo pod GPL-3.0.
