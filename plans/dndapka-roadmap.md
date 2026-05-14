# NomenOmen — Plan rozwoju na podstawie DndApka.docx

> **Dokument źródłowy:** `DndApka.docx`  
> **Data utworzenia:** 2026-04-21  
> **Legenda kolorów:** 🔴 Wysoki | 🟡 Średni | 🟢 Niski priorytet  
> **Oznaczenia:** (A.R.) = zaznaczony przez autora dokumentu jako ważny

---

## ETAP 1 — KRYTYCZNE BŁĘDY (Blokujące grywalność) 🔴

### 1.1 Podstawowe błędy strony

- [x] **1.1.1** Dodać favicon/ikonkę strony

### 1.2 Import z Hero's Diary (zgłoszona zgodność 100%, nie działa)

- [x] **1.2.1** Naprawić import biegłości i ekspertyz umiejętności
- [x] **1.2.2** Naprawić import ficzerów (features)
- [x] **1.2.3** Naprawić import złota (gold)
- [x] **1.2.4** Naprawić import akcji / bonus akcji / reakcji
- [x] **1.2.5** Naprawić import poziomu klasy (obecnie resetuje do 1, mimo że poziom postaci OK)
- [x] **1.2.6** Naprawić import zaklęć

### 1.3 Karta postaci — krytyczne błędy

- [x] **1.3.1** Naprawić biegłość i ekspertyzę — aktualnie nie działają w ogóle
- [x] **1.3.2** Naprawić inicjatywę — nie działa i brak możliwości ręcznej zmiany
- [x] **1.3.3** Naprawić dodawanie zaklęć — aktualnie niemożliwe lub bardzo nieintuicyjne
- [x] **1.3.4** Naprawić dodawanie ficzera ze Source — obecnie się nie zapisuje

### 1.4 Mapa — krytyczny bug

- [x] **1.4.1** Naprawić lag paska HP nad tokenem (znaczne opóźnienie przy aktualizacji)

---

## ETAP 2 — ZGODNOŚĆ Z D&D 5.5e (2024) 🔴

> Problem globalny: cała zawartość jest z edycji 2014, nie 2024 (5.5e)

### 2.1 Audyt i aktualizacja ras

- [ ] **2.1.1** Przegląd wszystkich ras w bazie danych
- [ ] **2.1.2** Aktualizacja ficzerów rasowych do 2024
- [ ] **2.1.3** Aktualizacja rozmiaru i prędkości per rasa
- [ ] **2.1.4** Usunięcie przestarzałych ras z 2014

### 2.2 Audyt i aktualizacja klas

- [ ] **2.2.1** Przegląd wszystkich klas
- [ ] **2.2.2** Usunięcie Arcane Tradition Wizarda (stara edycja)
- [ ] **2.2.3** Aktualizacja progression tables per klasa
- [ ] **2.2.4** Aktualizacja ficzerów klasowych do 2024

### 2.3 Audyt i aktualizacja podklas

- [ ] **2.3.1** Przegląd wszystkich podklas
- [ ] **2.3.2** Usunięcie nieistniejących w 2024 podklas
- [ ] **2.3.3** Dodanie nowych podklas z 2024

### 2.4 Audyt zaklęć

- [ ] **2.4.1** Przegląd listy zaklęć
- [ ] **2.4.2** Usunięcie zaklęć nieistniejących w 2024
- [ ] **2.4.3** Aktualizacja opisów i mechanik zaklęć do 2024
- [ ] **2.4.4** Dodanie nowych zaklęć z 2024

### 2.5 Audyt featów

- [ ] **2.5.1** Przegląd listy featów
- [ ] **2.5.2** Aktualizacja do 2024
- [ ] **2.5.3** Dodanie nowych featów z 2024

---

## ETAP 3 — KREATOR POSTACI 🔴

### 3.1 Rasy — automatyzacja

- [ ] **3.1.1** Automatyczne przypisywanie rozmiaru z wybranej rasy
- [ ] **3.1.2** Automatyczne przypisywanie prędkości z wybranej rasy
- [ ] **3.1.3** Automatyczne ładowanie ficzerów rasowych po wyborze rasy
- [ ] **3.1.4** Jeśli brak auto-prędkości — dodać pole do ręcznej zmiany

### 3.2 Background

- [ ] **3.2.1** Usunąć gotowe (hardcoded) tła
- [ ] **3.2.2** Dodać Custom Background z możliwością ręcznego wypełnienia
- [ ] **3.2.3** Dodać import background z 5etools JSON

### 3.3 Klasy — biegłości i startowy ekwipunek

- [ ] **3.3.1** Auto-przypisywanie biegłości w umiejętnościach po wyborze klasy
- [ ] **3.3.2** Auto-przypisywanie biegłości w narzędziach
- [ ] **3.3.3** Auto-przypisywanie biegłości w broniach
- [ ] **3.3.4** Auto-przypisywanie biegłości w pancerzach
- [ ] **3.3.5** Auto-przypisywanie biegłości w rzutach obronnych
- [ ] **3.3.6** Dodać ekran wyboru startowego ekwipunku (kilka opcji per klasa)

### 3.4 Subklasy

- [ ] **3.4.1** Dodać wybór subklasy podczas Level Up na odpowiednim poziomie
- [ ] **3.4.2** Zapisywać subklasę w danych postaci
- [ ] **3.4.3** Ładować ficzery subklasy automatycznie

### 3.5 Układ umiejętności (jak DnD Beyond)

- [ ] **3.5.1** Przeprojektować UI umiejętności
- [ ] **3.5.2** Grupować umiejętności przy atrybucie (np. Strength → Athletics)
- [ ] **3.5.3** Dodać rzut obronny przy każdym atrybucie
- [ ] **3.5.4** Wizualnie pokazywać proficiency/expertise/half-prof

### 3.6 Level Up — UI

- [ ] **3.6.1** Zmienić kolor/czcionkę przycisku Level Up (słabo widoczny)

### 3.7 HP na 1. poziomie

- [ ] **3.7.1** Automatyczne wyliczanie HP na 1. poziomie (max hit die + CON mod)
- [ ] **3.7.2** Dodać opcję ręcznej zmiany HP

### 3.8 Walidacja kreatora

- [ ] **3.8.1** Dodać walidację — wymagać wypełnienia wszystkich statystyk
- [ ] **3.8.2** Jeśli brak wartości — ustawiać domyślnie 10 (obecne zachowanie do zachowania)

---

## ETAP 4 — KARTA POSTACI 🔴

### 4.1 Armor Class (AC) — automatyczne wyliczanie

- [x] **4.1.1** Implementacja logiki: brak/lekki pancerz = 10 + DEX mod
- [x] **4.1.2** Implementacja logiki: średni pancerz = pancerz + DEX mod (max +2)
- [x] **4.1.3** Implementacja logiki: ciężki pancerz = samo AC pancerza
- [x] **4.1.4** Zachować opcję ręcznego override (dla ficzerów modyfikujących AC)

### 4.2 Combat Tab — kategoryzacja

- [x] **4.2.1** Dodać sekcję AKCJA
- [x] **4.2.2** Dodać sekcję BONUS AKCJA
- [x] **4.2.3** Dodać sekcję REAKCJA
- [x] **4.2.4** Dodać sekcję ATAKI
- [x] **4.2.5** Dodać sekcję POZOSTAŁE (rzeczy bez akcji, przydatne w walce)
- [x] **4.2.6** Możliwość przypisania ficzera do kategorii

### 4.3 Spell sloty i zasoby klasowe — auto-tracking

- [ ] **4.3.1** Automatyczne przypisywanie spell slotów na podstawie klasy i poziomu
- [ ] **4.3.2** Automatyczne przypisywanie Ki points (Monk)
- [ ] **4.3.3** Automatyczne przypisywanie Rage uses (Barbarian)
- [ ] **4.3.4** Automatyczne przypisywanie innych zasobów klasowych
- [ ] **4.3.5** UI do trackowania zużycia (klikalne kropki)

### 4.4 Biegłości i języki — przeniesienie

- [ ] **4.4.1** Usunąć biegłości z notatek
- [ ] **4.4.2** Stworzyć dedykowaną sekcję w zakładce umiejętności
- [ ] **4.4.3** Wyświetlać: bronie, pancerze, narzędzia, języki

### 4.5 Przedmioty — opisy i interaktywność

- [ ] **4.5.1** Dodać pole opisu do przedmiotów
- [ ] **4.5.2** System tagów efektów przedmiotów (np. +1 AC)
- [ ] **4.5.3** Automatyczne aplikowanie efektów equipowanych przedmiotów

### 4.6 Feat na Level Up

- [ ] **4.6.1** Dodać opcję wyboru feat (nie tylko ASI)
- [ ] **4.6.2** Dodać możliwość custom feat
- [ ] **4.6.3** Dodać import feat z 5etools JSON

### 4.7 Ficzery — edycja i odnowienie

- [x] **4.7.1** Dodać możliwość edytowania ficzerów (obecnie tylko usuwanie)
- [x] **4.7.2** Dodać konfigurację odnowienia: Long Rest / Short Rest / Both
- [x] **4.7.3** System automatycznego odnowienia przy odpoczynku

### 4.8 Death Saving Throws

- [x] **4.8.1** Dodać UI z 3 polami na sukcesy
- [x] **4.8.2** Dodać UI z 3 polami na porażki
- [x] **4.8.3** Logika automatycznego wyniku (3 sukcesy = stabilny, 3 porażki = śmierć)

### 4.9 Heroiczna Inspiracja (A.R.)

- [x] **4.9.1** Dodać pole Heroic Inspiration (max 1)
- [ ] **4.9.2** DM może nadawać inspirację
- [ ] **4.9.3** Gracz może użyć do przerzutu dowolnego rzutu
- [ ] **4.9.4** UI wskaźnik (jak na DnD Beyond)

### 4.10 Advantage/Disadvantage na skillach (A.R.)

- [ ] **4.10.1** Dodać możliwość ręcznego ustawiania Adv/Disadv per skill
- [ ] **4.10.2** Wizualnie pokazywać Prof/Expertise/Half-prof przy każdym skillu

### 4.11 Modyfikatory z ficzerów (A.R.)

- [ ] **4.11.1** System automatycznego wyliczania bonusów z ficzerów
- [ ] **4.11.2** Aplikowanie do odpowiednich statystyk (AC, skills, saves etc.)

### 4.12 Podatności i rezystancje

- [x] **4.12.1** Dodać pola na resistance (np. fire, cold)
- [x] **4.12.2** Dodać pola na vulnerability
- [x] **4.12.3** Dodać pola na immunity
- [x] **4.12.4** Dodać pola na condition immunities

### 4.13 Zasoby akcji w walce (A.R.)

- [ ] **4.13.1** Dodać 3 klikalne kropki: Akcja, Bonus Akcja, Reakcja
- [ ] **4.13.2** Widoczne tylko podczas aktywnej walki/inicjatywy
- [ ] **4.13.3** Automatyczny reset na początku nowej tury postaci

### 4.14 Eksport postaci (A.R.)

- [ ] **4.14.1** Eksport do JSON
- [ ] **4.14.2** Eksport do PDF (opcjonalnie)

---

## ETAP 5 — ZAKLĘCIA (SPELLE) 🔴

### 5.1 Podstawowa funkcjonalność

- [ ] **5.1.1** Naprawić dodawanie zaklęć do karty postaci
- [ ] **5.1.2** UI wyboru zaklęć z listy
- [ ] **5.1.3** Filtrowanie zaklęć per klasa

### 5.2 Spell sloty — tracking

- [ ] **5.2.1** Wersja light: klikalne kropki per poziom slotu
- [ ] **5.2.2** DM widzi spell sloty graczy
- [ ] **5.2.3** Wersja medium: przycisk "Cast" przy zaklęciu

### 5.3 Upcasting

- [ ] **5.3.1** Popup z wyborem poziomu slotu przy rzucaniu zaklęcia
- [ ] **5.3.2** Walidacja — nie można castować na niższym poziomie niż bazowy

### 5.4 Spellbook — podgląd

- [ ] **5.4.1** Szybki podgląd spellbooka podczas gry
- [ ] **5.4.2** Opisy przygotowanych zaklęć
- [ ] **5.4.3** Oznaczenie prepared vs known spells

### 5.5 Customowe zaklęcia (A.R.)

- [ ] **5.5.1** Kreator zaklęcia (nazwa, poziom, czas, zasięg, opis)
- [ ] **5.5.2** Import zaklęć z 5etools JSON
- [ ] **5.5.3** Formatowanie Markdown w opisach zaklęć

---

## ETAP 6 — MULTIKLASOWANIE (A.R.) 🔴

### 6.1 Level Up — wybór klasy

- [ ] **6.1.1** Przy Level Up: opcja "Dodaj poziom do bieżącej klasy"
- [ ] **6.1.2** Przy Level Up: opcja "Dodaj poziom z nowej klasy" (jak BG3)
- [ ] **6.1.3** Dla postaci z wieloma klasami: dialog wyboru klasy

### 6.2 UI postaci

- [ ] **6.2.1** Wyświetlać podział poziomów per klasa (np. "Fighter 3 / Rogue 2")
- [ ] **6.2.2** Menu pokazujące strukturę poziomów

### 6.3 Spell sloty — multiklasowanie

- [ ] **6.3.1** Implementacja tabeli spell slotów dla multiclassingu (5.5e rules)
- [ ] **6.3.2** Przeliczanie łączne dla połówkowych i pełnych casterów

### 6.4 Biegłości — multiklasowanie

- [ ] **6.4.1** Implementacja ograniczonych biegłości przy multiclassingu (zgodnie z 5.5e)

---

## ETAP 7 — MAPA I TOKENY 🟡

### 7.1 Pasek HP — fix

- [ ] **7.1.1** Diagnoza przyczyny lagowania
- [ ] **7.1.2** Optymalizacja aktualizacji HP baru

### 7.2 DM — przesuwanie przez ściany (A.R.)

- [ ] **7.2.1** DM może przesuwać tokeny ignorując ściany
- [ ] **7.2.2** Opcja "niewidzialny token" = ściany nie obowiązują

### 7.3 Rysowanie na mapie (A.R.)

- [ ] **7.3.1** Narzędzie do rysowania linii
- [ ] **7.3.2** Narzędzie do rysowania kształtów (koła, prostokąty)
- [ ] **7.3.3** Opcja półprzezroczystości rysunków
- [ ] **7.3.4** Kolory do wyboru

### 7.4 Aury (A.R.)

- [ ] **7.4.1** System aur podczepianych pod tokeny
- [ ] **7.4.2** Konfiguracja promienia aury
- [ ] **7.4.3** Kolor i przezroczystość aury

### 7.5 Linijka dla graczy

- [ ] **7.5.1** Narzędzie do mierzenia odległości
- [ ] **7.5.2** Wyświetlanie odległości w ft/squares

### 7.6 Szablony zaklęć

- [ ] **7.6.1** Kółka (Sphere/Cylinder)
- [ ] **7.6.2** Stożki (Cone)
- [ ] **7.6.3** Kwadraty i prostokąty (Cube/Line)
- [ ] **7.6.4** Konfiguracja rozmiaru szablonu

### 7.7 Trackowanie speed w walce (A.R.)

- [ ] **7.7.1** Wyświetlanie pozostałego ruchu
- [ ] **7.7.2** Blokada ruchu dalej niż speed (dla graczy)
- [ ] **7.7.3** DM nie ma limitu ruchu

### 7.8 Przyczepianie obiektów do tokena (A.R.)

- [ ] **7.8.1** System parent-child dla tokenów
- [ ] **7.8.2** Ruch rodzica = ruch dziecka

### 7.9 Wysokość tokenów (A.R.)

- [ ] **7.9.1** Dodać parametr Z (wysokość) do tokena
- [ ] **7.9.2** Wizualne oznaczenie wysokości
- [ ] **7.9.3** Uwzględnianie wysokości w mierzeniu odległości (3D)

### 7.10 Podgląd postaci na mapie

- [ ] **7.10.1** Ficzery widoczne w podglądzie tokena
- [ ] **7.10.2** Ilość pozostałych użyć ficzerów

---

## ETAP 8 — DM TOOLS 🟡

### 8.1 Level Up przez DM (A.R.)

- [ ] **8.1.1** DM może dać Level Up dowolnej postaci gracza
- [ ] **8.1.2** Powiadomienie dla gracza

### 8.2 Bestiariusz — baza potworów

- [ ] **8.2.1** Baza gotowych potworów/NPC ze stat blokami (SRD)
- [ ] **8.2.2** Wyszukiwarka po CR, typie, nazwie
- [ ] **8.2.3** Szybkie dodawanie potwora na mapę

### 8.3 Bestiariusz — custom creatures

- [ ] **8.3.1** Kreator własnego potwora/NPC
- [ ] **8.3.2** Zapisywanie custom potworów
- [ ] **8.3.3** Import potworów z JSON

---

## ETAP 9 — MINIONY I SUMMONY (A.R.) 🟢

### 9.1 Tokeny summonów

- [ ] **9.1.1** Gracz może mieć dodatkowe tokeny (summony)
- [ ] **9.1.2** Summony mają własne statystyki

### 9.2 Sterowanie summonami

- [ ] **9.2.1** Gracz może poruszać swoimi summonami
- [ ] **9.2.2** Gracz widzi przez swoje summony (fog of war)

### 9.3 Stat bloki summonów

- [ ] **9.3.1** Opcja dołączenia stat bloków summonów do karty postaci
- [ ] **9.3.2** Summony z własnymi ficzerami
- [ ] **9.3.3** Przywołanie summona na sesji z karty postaci

---

## ETAP 10 — POMYSŁY / NICE TO HAVE 🟢

### 10.1 Zakładka z featami

- [ ] **10.1.1** Dedykowana zakładka z listą wszystkich featów postaci
- [ ] **10.1.2** Opisy i pozostałe użycia

### 10.2 Marketplace

- [ ] **10.2.1** DM ustawia stock sklepu (przedmioty + ceny)
- [ ] **10.2.2** Gracze mogą kupować za swoje złoto
- [ ] **10.2.3** Gracze mogą sprzedawać przedmioty
- [ ] **10.2.4** Przedmioty auto-dodają się do ekwipunku

### 10.3 Oddzielne UI dla graczy i DM

- [ ] **10.3.1** Projekt UI dla widoku gracza
- [ ] **10.3.2** Projekt UI dla widoku DM
- [ ] **10.3.3** Implementacja rozdzielonego UI

---

## Podsumowanie

| Etap      | Nazwa           | Priorytet | Zadań   |
| --------- | --------------- | --------- | ------- |
| 1         | Krytyczne błędy | 🔴 Wysoki | 13      |
| 2         | Zgodność 5.5e   | 🔴 Wysoki | 17      |
| 3         | Kreator postaci | 🔴 Wysoki | 21      |
| 4         | Karta postaci   | 🔴 Wysoki | 42      |
| 5         | Zaklęcia        | 🔴 Wysoki | 13      |
| 6         | Multiklasowanie | 🔴 Wysoki | 9       |
| 7         | Mapa i tokeny   | 🟡 Średni | 22      |
| 8         | DM Tools        | 🟡 Średni | 8       |
| 9         | Miniony/Summony | 🟢 Niski  | 8       |
| 10        | Pomysły         | 🟢 Niski  | 8       |
| **RAZEM** |                 |           | **161** |

---

## Sugerowana kolejność implementacji

> **UWAGA: Zaktualizowano po wdrożeniu systemu 5etools Content Library (Fazy 0-6)**
> Szczegóły: `plans/5etools-content-system.md`

| ETAP | Status po wdrożeniu Content Library |
|---|---|
| **ETAP 1** | ✅ Zakończony |
| **ETAP 2** (Zgodność 5.5e) | **Rozwiązany** — import sourcebooków XPHB/XDMG/XMM daje pełną zawartość 2024. Ręczny audyt niepotrzebny. |
| **ETAP 3** (Kreator postaci) | **Odblokowany** — content pickery dla rasy/klasy/tła/ekwipunku/zaklęć |
| **ETAP 4** (Karta postaci) | **Częściowo odblokowany** — dane featów, zaklęć i przedmiotów z content library |
| **ETAP 5** (Zaklęcia) | **Odblokowany** — pełna baza zaklęć z filtrowaniem po klasie |
| **ETAP 6** (Multiclassing) | **Dane gotowe** — tabele slotów, wymagania wstępne z 5etools |
| **ETAP 7** (Mapa) | Bez zmian |
| **ETAP 8** (DM Tools) | **Odblokowany** — pełny bestiariusz przez content library |

### Nowa kolejność implementacji

1. **ETAP 1** ✅ (zakończony)
2. **Content Library Fazy 0-6** ✅ (zakończone — parser, schemat, serwer, realtime, UI, seed)
3. **ETAP 3** — Kreator postaci (używa content pickerów)
4. **ETAP 4** — Karta postaci (sloty zaklęć, zasoby, featy z content library)
5. **ETAP 5** — Zaklęcia (pełny system z content library)
6. **ETAP 6** — Multiclassing (dane klas z content library)
7. **ETAP 7** — Mapa i tokeny
8. **ETAP 8** — DM Tools (bestiariusz z content library)
9. **ETAP 9-10** — Summony, nice-to-have

---

## Changelog

| Data | Zmiana |
|---|---|
| 2026-05-14 | Wdrożono 5etools Content Library (Fazy 0-6): parsery, schemat DB, API serwera, realtime sync, UI biblioteki treści, seed SRD z 5etools, testowa kampania z 5 postaciami na 20 poziomie |
