# Specifica di dominio: Torneo

## 1. Scopo

Definire il comportamento della prima versione del dominio Tournament: lo staff crea e gestisce un torneo per il proprio club, raccoglie le iscrizioni, organizza le fasi e i match, registra i risultati e conclude l'evento con piazzamenti, premi e aggiornamenti del livello dei player.

Questa è una specifica funzionale. Non definisce API o schema di persistenza.

### Convenzioni

- **Requisito**: comportamento confermato.
- **Proposta da validare**: scelta esplicita proposta per rendere implementabile una risposta ancora generica.
- **Questione aperta**: dettaglio che necessita di conferma; non va assunto come requisito.

## 2. Perimetro

### Prima versione

- Modalità girone ed eliminazione diretta.
- Tornei creati e gestiti dallo staff del club organizzatore.
- Tornei individuali o a coppie, secondo la configurazione; nel torneo tutte le squadre hanno lo stesso numero di player.
- Campi del club riservati per tutta la durata del torneo rispetto ai booking ordinari.
- Numero di set, spareggi e regole del punto d'oro configurabili per torneo e per fase.
- Premi multipli ordinati per piazzamento.
- Aggiornamento del livello al termine del torneo, riferito a `tournamentId`.

### Fuori perimetro

- **Americana**: rinviata a una fase successiva.
- Pagamenti, incassi e rimborsi: il prezzo rimane informativo.

## 3. Modello del dominio

- **Torneo**: competizione organizzata da un solo club.
- **Staff**: utenti appartenenti allo staff del club organizzatore. Non sono previsti ruoli interni distinti.
- **Player**: account registrato che partecipa al torneo.
- **Squadra**: gruppo di player che partecipa come un'unica iscrizione. Può essere composta da un player o da una coppia; la dimensione è uniforme nel torneo.
- **Fase**: parte della competizione, come girone, preliminare o tabellone a eliminazione diretta.
- **Match**: incontro tra due player o due squadre, con campo, fase, regole e risultato.
- **No-show (`shadow`)**: player iscritto che non si presenta all'evento.
- **Storico livello torneo**: registrazione aggregata della variazione di livello del player, conservata in una tabella dedicata e collegata al torneo tramite `tournamentId`.

## 4. Specifiche funzionali

### TOR-001 — Creazione e autorizzazione

**Dato** un utente che crea o modifica un torneo,  
**quando** il sistema autorizza l'operazione,  
**allora** verifica che l'utente appartenga allo staff del club organizzatore.

L'utente seleziona il club per cui opera. L'appartenenza a più staff non concede permessi su club diversi da quello del torneo. La stessa regola di appartenenza si applica alle operazioni di gestione del torneo.

### TOR-002 — Campi e disponibilità

**Dato** un torneo associato a un club,  
**quando** lo staff seleziona i campi,  
**allora** può selezionare solo campi appartenenti al club organizzatore.

I campi selezionati sono bloccati per le prenotazioni ordinarie per tutta la durata del torneo. Gli orari di apertura e chiusura del club non limitano la pianificazione del torneo.

Un match senza campo assegnato resta `SCHEDULED` ma in attesa di campo e non può iniziare. Lo staff può assegnare il campo in seguito aggiornando il match. Due match non possono essere in corso contemporaneamente sullo stesso campo.

La disponibilità rispetto a booking e agli altri match deve comunque essere verificata: il fatto che gli orari del club siano ignorati non permette sovrapposizioni.

### TOR-003 — Iscrizioni, player e squadre

Ogni partecipante deve avere un player registrato. Il torneo è configurabile come individuale o a coppie; la dimensione della squadra scelta vale per tutte le squadre del torneo.

Le iscrizioni possono essere create dallo staff o dai player:

- lo staff può creare una squadra e invitare i player;
- un player può creare una squadra, invitare un compagno oppure lasciare un posto libero;
- un invito è `PENDING` fino all'accettazione;
- se un invito viene rifiutato, il posto si libera immediatamente senza richiedere un'azione dello staff;
- il creatore e un player che occupa direttamente un posto libero sono `ACCEPTED`;
- una squadra è completa quando tutti i posti previsti sono occupati e tutti i membri sono `ACCEPTED`.

Gli stati riutilizzano quelli del dominio booking: `PENDING`, `ACCEPTED` e `REMOVED`. Non è necessario introdurre uno stato `READY` se la prontezza è derivabile dalla completezza della squadra e dall'accettazione dei player.

Se il creatore lascia una squadra, la squadra non viene eliminata: il posto del creatore torna libero. Lo staff può rimuovere player o squadre durante la fase di iscrizione. Dopo la chiusura delle iscrizioni la composizione delle squadre è bloccata.

La capienza si esprime in squadre/iscrizioni (ad esempio 8, 16 o 32). Il numero massimo di player è:

`numero massimo di squadre × player per squadra`

Il torneo non può iniziare finché tutte le squadre non sono complete e tutti i player inclusi non sono `ACCEPTED`. La generazione dei match chiude le iscrizioni.

### TOR-004 — Gironi e fasi della competizione

La prima versione supporta girone ed eliminazione diretta. L'Americana non è selezionabile.

#### Girone

Ogni squadra affronta una volta tutte le altre del proprio girone. Per esempio, un girone con quattro squadre genera sei match: A-B, A-C, A-D, B-C, B-D e C-D.

Lo staff sceglie il numero dei gironi, assegna le squadre e sceglie l'ordine iniziale, casualmente o manualmente. I gironi possono avere dimensioni diverse. L'ordine di calendario è esplicito; con cinque squadre, una sequenza può iniziare con A-B, C-D, E-A e proseguire fino a completare tutti gli accoppiamenti.

La classifica del girone considera, nell'ordine:

1. vittorie;
2. set vinti;
3. game vinti;
4. in caso di ulteriore parità, differenza tra game vinti e game persi.

Se la parità persiste, lo staff può organizzare un match di spareggio o decidere manualmente l'ordine. La decisione manuale è attribuita all'operatore e può includere una nota.

Al completamento dei match del girone, il sistema espone risultati e dati aggregati. Lo staff decide quali squadre avanzano e se la fase successiva sarà un altro girone o l'eliminazione diretta; non si applica una regola automatica di qualificazione.

#### Eliminazione diretta e preliminari

Lo staff può creare preliminari per ottenere il numero di squadre desiderato per il tabellone. La struttura dei preliminari è gestita liberamente dallo staff: il sistema permette di creare match, registrare i risultati ed esporre i dati, ma non impone un algoritmo fisso di qualificazione.

Per ogni squadra il sistema mostra:

- match vinti e persi;
- game vinti e persi;
- differenza game (`game vinti - game persi`).

I punti di un tie-break non aggiungono game alla differenza. In caso di parità nei dati usati per la selezione, lo staff può creare un altro match o decidere manualmente chi avanza.

Lo staff inserisce nel tabellone le squadre qualificate e ne definisce la posizione prima dell'avvio della fase principale. Dopo l'avvio di un match della fase principale, la scaletta non può essere modificata manualmente.

### TOR-005 — Regole dei match

Ogni fase può personalizzare le proprie regole. Se una fase non specifica una regola, eredita quella generale del torneo.

La configurazione permette di definire:

- numero di set;
- modalità per risolvere un match con numero pari di set vinti;
- tie-break decisivo e punteggio obiettivo (per esempio 7 o 10);
- game decisivo ("game secco");
- applicazione del punto d'oro al game, al tie-break o a entrambi.

Se i set configurati producono un pari numero di set vinti, lo staff può configurare un set aggiuntivo, un tie-break o un game secco per determinare il vincitore. Il totale dei game vinti nel match non è una modalità di spareggio.

Con il punto d'oro attivo, il punto successivo decide il game o tie-break nell'ambito a cui è applicato. Per esempio, con obiettivo tie-break 9, a 8-8 il punto successivo determina la vittoria sul 9-8. Senza punto d'oro si continua con un vantaggio di due punti.

**Invariante:** le regole effettive di un match devono sempre determinare un solo vincitore.

### TOR-006 — Risultati, calendario e correzioni

Quando viene registrato un risultato valido, il sistema determina il vincitore secondo le regole applicabili e aggiorna i dati della fase.

Un punteggio può essere corretto solo prima che inizi il match successivo nell'ordine del calendario. La regola si applica anche ai gironi, dove i match non hanno necessariamente una dipendenza diretta nel tabellone. Dopo l'avvio del match successivo, il punteggio precedente non è più modificabile.

Nella fase principale a eliminazione diretta, dopo l'avvio di un match non si può modificare manualmente la scaletta o sostituire le squadre.

### TOR-007 — Ritiro, squalifica e no-show

In caso di ritiro o squalifica, la squadra avversaria avanza. Un match non giocato viene registrato come esito amministrativo, non come punteggio di un match disputato.

`shadow` indica uno o più player iscritti che non si presentano. Se manca un componente richiesto per completare la squadra, la squadra non è ammessa al torneo o al match e la squadra avversaria avanza.

Gli esiti amministrativi e i match non disputati non entrano nel calcolo del livello.

### TOR-008 — Premi e pari merito

I premi sono un elenco ordinato di stringhe:

- massimo 50 parole per stringa;
- indice 0 = primo posto, indice 1 = secondo posto e così via;
- il testo non determina il piazzamento.

In caso di pari merito, lo staff decide l'ordine manualmente oppure organizza un match aggiuntivo. Il risultato del match aggiuntivo viene conteggiato. La decisione manuale è disponibile a tutto lo staff e può includere una nota.

Il prezzo del torneo è solo informativo: non avvia pagamenti o rimborsi.

### TOR-009 — Aggiornamento del livello

Il livello viene aggiornato una sola volta alla conclusione del torneo. Ricevono l'aggiornamento solo i player che hanno disputato almeno un match valido; ritiri, squalifiche e no-show non sono match giocati.

All'avvio del torneo il sistema fotografa il livello di ogni player partecipante e calcola la media dei livelli di tutti i player iscritti e accettati. Questa media resta invariata per il calcolo finale, anche se durante il torneo cambia il livello di un player o un partecipante non disputa poi alcun match.

La formula riprende il calcolo booking ([Player](../../src/player/domain/player.aggregate.ts), [RecordBookingMatchResultService](../../src/player/application/record-booking-match-result.service.ts)), usando il piazzamento finale al posto del risultato di un singolo match:

1. Per ogni player, `livello_iniziale` è il suo livello fotografato all'avvio; `media_iniziale` è la media dei livelli di tutti i player partecipanti fotografata nello stesso momento.
2. Il risultato atteso individuale è:

   `E = 1 / (1 + 10 ^ ((media_iniziale - livello_iniziale) / 2))`

3. Il piazzamento viene convertito in un risultato effettivo `S` tra 0 e 1:

   `S = (numero_posizioni - posizione) / (numero_posizioni - 1)`

   La posizione è 1-based; il primo posto ottiene `S = 1` e l'ultimo `S = 0`. In un torneo a coppie ogni player della squadra riceve il risultato effettivo associato al piazzamento della squadra.
4. `K` usa le soglie già adottate dal booking in base al numero di match valutati precedentemente dal player: `0.4` con meno di 10 match, `0.2` da 10 a 29, `0.1` da 30 in poi.
5. Si applica una sola volta per player:

   `nuovo_livello = round2(clamp(livello_iniziale + K * (S - E), 0, 7))`

   Il livello resta nell'intervallo 0–7 ed è arrotondato a due decimali. Il piazzamento incide sul risultato effettivo `S`; non si aggiunge un bonus distinto.
6. La media iniziale è calcolata sui player partecipanti, mentre `numero_posizioni` conta le squadre/iscrizioni classificate. Se un player non ha disputato match validi, non viene aggiornato anche se ha un piazzamento.
7. La conclusione ripetuta non deve duplicare l'aggiornamento.

Lo storico del livello torneo è conservato in una tabella dedicata, con un record per player e torneo. Il record deve permettere di ricostruire il calcolo e include almeno: player e torneo, livello iniziale, media iniziale del torneo, posizione finale, `E`, `S`, `K`, livello finale e data del calcolo. `PlayerLevelHistory` non viene estesa con un riferimento al torneo; resta separata dallo storico aggregato dei tornei.

**Formula proposta da validare prima dell'implementazione:** normalizzare il piazzamento con `S` come sopra e usare la media iniziale di tutti i player come livello avversario di riferimento per `E`. Le soglie `K` sono quelle del booking. Questa formula non elabora i match del torneo uno per uno.

## 5. Flusso principale

1. Lo staff seleziona il club e crea il torneo.
2. Configura campi, capienza, modalità singola/coppia, gruppi, regole e premi.
3. Player e staff creano le squadre e inviano o accettano inviti.
4. Il torneo si avvia solo quando tutte le squadre sono complete e tutti i player sono `ACCEPTED`; le iscrizioni si chiudono con la generazione dei match.
5. Lo staff assegna i campi; un match senza campo resta `SCHEDULED` e non può essere avviato.
6. Le partite vengono giocate secondo il calendario e le regole della fase.
7. Nei gironi, lo staff sceglie qualificati e fase successiva. Nei preliminari, lo staff gestisce i match e compone il tabellone principale prima del suo avvio.
8. Ritiro, squalifica e no-show sono registrati come esiti amministrativi.
9. A fine torneo si assegnano piazzamenti e premi e si aggiorna una sola volta il livello dei player che hanno disputato match.

## 6. Criteri di accettazione

1. Solo lo staff del club organizzatore può creare o modificare il torneo.
2. Il torneo può selezionare solo campi del club organizzatore; i campi sono bloccati ai booking ordinari per tutta la durata del torneo.
3. Il torneo può essere pianificato fuori dagli orari di apertura, ma non può generare conflitti di disponibilità.
4. Un match senza campo è `SCHEDULED` e non può iniziare; non possono svolgersi due match contemporaneamente sullo stesso campo.
5. Si può scegliere torneo individuale o a coppie; tutte le squadre hanno lo stesso numero di player.
6. Inviti, accettazioni e rimozioni usano stati coerenti con `PENDING`, `ACCEPTED` e `REMOVED`.
7. Il torneo non si avvia se una squadra è incompleta o un player incluso non è `ACCEPTED`.
8. Lo staff può rimuovere un player o una squadra durante le iscrizioni; se il creatore lascia una squadra, il posto diventa vacante e la squadra non è eliminata.
9. Nei gironi ogni squadra affronta una volta tutte le altre del proprio gruppo e lo staff decide gruppi e fasi successive.
10. Nei preliminari lo staff gestisce liberamente i match; il sistema mostra game vinti/persi e differenza, con tie-break valutati zero game.
11. Set, tie-break, game secco e punto d'oro possono essere configurati per fase e determinano sempre un vincitore.
12. Un punteggio è correggibile solo prima dell'avvio del match successivo nel calendario.
13. Dopo l'avvio della fase principale non si può modificare la scaletta manualmente.
14. Un no-show parziale rende la squadra non ammissibile e fa avanzare l'avversaria; l'esito non è conteggiato come match giocato per il livello.
15. I premi rispettano il limite di 50 parole e sono assegnati secondo l'indice dell'elenco; lo staff risolve eventuali pari merito.
16. Il livello è aggiornato una sola volta a fine torneo per ogni player con almeno un match valido; il calcolo usa livello individuale iniziale, piazzamento e media iniziale dei livelli dei partecipanti, registrandone i dati in uno storico torneo dedicato.
17. Il prezzo non attiva logiche di pagamento.