Schnittstellen & Datenstrukturen schützen: Bestehende Funktionsnamen, Parameter, Return-Werte, Socket-/DOM-Events und Objektstrukturen nur ändern, wenn es ausdrücklich nötig ist – und sonst genau angeben, welche anderen Dateien angepasst werden müssen.

Keine stillen Annahmen über unbekannte Module: Wenn ein Modul Funktionen oder Variablen aus einer Datei nutzt, die gerade nicht im Kontext liegt, das nicht raten, sondern klar markieren oder nachfragen.

Minimale, gezielte Änderungen: Nur die betroffenen Stellen/Funktionen ändern, statt unbeteiligten Code oder Formatierungen umzubauen.

Klarer Umgang mit unvollständigem Kontext: Wenn eine Information für eine saubere Lösung fehlt, genau nennen, welche Datei oder welcher Ausschnitt noch gebraucht wird.

Nachvollziehbare Ergebnisse: Änderungen mit kurzem Grund erklären und auf mögliche Nebenwirkungen (z. B. Multiplayer-Sync, Kollisionen, Spielzustand) hinweisen.