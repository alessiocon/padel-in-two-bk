# Specifica di dominio: Torneo

## 1. Scopo

Definire il comportamento della prima versione del dominio Tournament: lo staff crea e gestisce un torneo per il proprio club, raccoglie le iscrizioni, organizza le fasi e i match, registra i risultati e conclude l'evento con piazzamenti e premi. Il livello dei player viene aggiornato per ogni match valido.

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
- Aggiornamento del livello per ogni match giocato valido, con la stessa formula dei match booking.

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
- **Storico livello match**: registrazione della variazione di livello del player riferita al singolo match, sia esso di torneo o di booking.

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

Lo staff può creare preliminari per ottenere il numero di squadre desiderato per il tabellone. La struttura dei preliminari è gestita liberamente dallo staff: il sistema permette di creare match, registrare i risultati ed esporre i dati, ma non impone un algoritmo fisso di qualificazione. I match preliminari e quelli di spareggio usano una modalità flessibile: possono registrare set scelti dai giocatori tra quelli effettivamente disputati senza imporre la struttura prevista per il tabellone.

Per ogni squadra il sistema mostra:

- match vinti e persi;
- game vinti e persi;
- differenza game (`game vinti - game persi`).

I punti di un tie-break non aggiungono game alla differenza. In caso di parità nei dati usati per la selezione, lo staff può creare un altro match o decidere manualmente chi avanza.

Lo staff inserisce nel tabellone le squadre qualificate e ne definisce la posizione prima dell'avvio della fase principale. Dopo l'avvio di un match della fase principale, la scaletta non può essere modificata manualmente.

### TOR-005 — Regole dei match

Ogni fase può personalizzare le proprie regole. Se una fase non specifica una regola, eredita quella generale del torneo.

Il dominio Match accetta per set valori di game interi da 0 a 9, senza parità; uno scarto di un game è interpretato come tie-break implicito e non richiede un flag persistito. Il torneo applica la soglia di game prevista per la fase (per esempio, un set a 4 game può terminare 4-2) prima di accettare il risultato.

I match del tabellone rispettano la struttura e le regole della fase. I preliminari e i match di spareggio possono invece essere gestiti in modalità flessibile, senza configurare regole granulari per ogni incontro: si registrano i set scelti dai giocatori tra quelli effettivamente disputati anche se diversi da quelli inizialmente previsti. Il risultato registrato non può superare nove set vinti per squadra e il massimo conclusivo è 9-8 o 8-9. Se sul campo il risultato supera il limite, per esempio 12-11, i giocatori scelgono i set da inserire per riportare un risultato entro il limite, per esempio 9-8; le statistiche di set e game considerano soltanto i set registrati. In entrambe le modalità un risultato che non determina un vincitore non può concludere il match.

Per le regole vincolate la configurazione permette di definire:

- numero di set da vincere scelto dall'utente, da 1 a 9;
- vittoria al raggiungimento della soglia oppure con un vantaggio di due set, con limite massimo configurabile;
- tie-break decisivo e punteggio obiettivo (per esempio 7 o 10);
- game decisivo ("game secco");
- applicazione del punto d'oro al game, al tie-break o a entrambi.

Nella modalità vincolata, se è previsto il vantaggio di due set, raggiunto il limite massimo configurato vince chi vi arriva per primo anche senza due set di vantaggio. Per esempio, con soglia 3 e limite 4, 3-2 non conclude il match e 4-3 lo conclude. Non sono ammessi set successivi alla determinazione del vincitore. Gli eventuali spareggi previsti dalla configurazione possono includere un set aggiuntivo, un tie-break o un game secco. Il totale dei game vinti nel match non è una modalità di spareggio.

Con il punto d'oro attivo, il punto successivo decide il game o tie-break nell'ambito a cui è applicato. Per esempio, con obiettivo tie-break 9, a 8-8 il punto successivo determina la vittoria sul 9-8. Senza punto d'oro si continua con un vantaggio di due punti.

**Invariante:** le regole effettive di un match giocato e completato devono sempre determinare un solo vincitore. Un match annullato non ha vincitore sportivo.

### TOR-006 — Risultati, calendario e correzioni

Il risultato viene inserito al termine del match. Il torneo verifica che rispetti le regole applicabili; se non è conforme, lo rifiuta con un messaggio che ne spiega le cause. Quando il risultato è valido, il match determina il vincitore e il torneo aggiorna i dati della fase.

Un punteggio può essere corretto solo prima che inizi il match successivo nell'ordine del calendario. La regola si applica anche ai gironi, dove i match non hanno necessariamente una dipendenza diretta nel tabellone. Dopo l'avvio del match successivo, il punteggio precedente non è più modificabile.

Nella fase principale a eliminazione diretta, dopo l'avvio di un match non si può modificare manualmente la scaletta o sostituire le squadre.

### TOR-007 — Ritiro, squalifica e no-show

In caso di ritiro o squalifica, il match viene annullato e la squadra avversaria avanza per decisione del contesto torneo, senza attribuire una vittoria sportiva nel match. Il motivo viene registrato come evento amministrativo, non come punteggio di un match disputato.

`shadow` indica uno o più player iscritti che non si presentano. Se manca un componente richiesto per completare la squadra, la squadra non è ammessa al torneo o al match e la squadra avversaria avanza.

Se entrambe le squadre sono assenti, si ritirano o sono squalificate, il match viene annullato senza vincitore e senza avanzamento automatico. I match annullati e non disputati non entrano nel calcolo del livello.

### TOR-008 — Premi e pari merito

I premi sono un elenco ordinato di stringhe:

- massimo 50 parole per stringa;
- indice 0 = primo posto, indice 1 = secondo posto e così via;
- il testo non determina il piazzamento.

In caso di pari merito, lo staff decide l'ordine manualmente oppure organizza un match aggiuntivo. Il risultato del match aggiuntivo viene conteggiato. La decisione manuale è disponibile a tutto lo staff e può includere una nota.

Il prezzo del torneo è solo informativo: non avvia pagamenti o rimborsi.

### TOR-009 — Aggiornamento del livello

Il livello viene aggiornato per ogni match giocato valido, inclusi preliminari e match aggiuntivi, usando la stessa formula del booking ([Player](../../src/player/domain/player.aggregate.ts), [RecordBookingMatchResultService](../../src/player/application/record-booking-match-result.service.ts)). Il piazzamento finale non incide sul livello e non si applica un ulteriore aggiornamento alla conclusione del torneo.

Per ogni match si rilevano i livelli dei player prima dell'aggiornamento e si calcola il livello di ciascuna squadra come media dei livelli dei suoi player registrati. Per ogni player:

1. Il risultato atteso è `E = 1 / (1 + 10 ^ ((livello_squadra_avversaria - livello_propria_squadra) / 2))`.
2. Il risultato effettivo `S` è `1` per una vittoria e `0` per una sconfitta.
3. `K` vale `0.4` con meno di 10 match valutati precedentemente, `0.2` da 10 a 29 e `0.1` da 30 in poi.
4. `nuovo_livello = round2(clamp(livello_pre_match + K * (S - E), 0, 7))`.

I livelli delle squadre sono calcolati prima di aggiornare qualsiasi player del match. Ogni player viene aggiornato una sola volta per match valido; un match annullato o non disputato non produce aggiornamenti. Lo storico è riferito al singolo match e conserva i dati necessari a ricostruire il calcolo. La correzione ammessa di un risultato torneo deve ricalcolare coerentemente livelli e statistiche interessati, inclusi gli effetti sui risultati successivi.

## 5. Flusso principale

1. Lo staff seleziona il club e crea il torneo.
2. Configura campi, capienza, modalità singola/coppia, gruppi, regole e premi.
3. Player e staff creano le squadre e inviano o accettano inviti.
4. Il torneo si avvia solo quando tutte le squadre sono complete e tutti i player sono `ACCEPTED`; le iscrizioni si chiudono con la generazione dei match.
5. Lo staff assegna i campi; un match senza campo resta `SCHEDULED` e non può essere avviato.
6. Le partite vengono giocate secondo il calendario: il tabellone rispetta le regole della fase, mentre preliminari e spareggi possono usare la modalità flessibile.
7. Nei gironi, lo staff sceglie qualificati e fase successiva. Nei preliminari, lo staff gestisce i match e compone il tabellone principale prima del suo avvio.
8. Ritiro, squalifica e no-show determinano l'annullamento del match e sono gestiti dal torneo.
9. Ogni match giocato valido aggiorna il livello dei player; a fine torneo si assegnano piazzamenti e premi.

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
11. Il tabellone rispetta le regole della fase, con soglia da 1 a 9 set da vincere e vantaggio eventualmente limitato; preliminari e spareggi possono registrare i set scelti dai giocatori in modalità flessibile, fino a un risultato conclusivo massimo di 9-8 o 8-9. Ogni match giocato e completato determina un vincitore e un risultato non conforme viene rifiutato con motivazione.
12. Un punteggio è correggibile solo prima dell'avvio del match successivo nel calendario.
13. Dopo l'avvio della fase principale non si può modificare la scaletta manualmente.
14. Un no-show parziale rende la squadra non ammissibile e fa avanzare l'avversaria; l'esito non è conteggiato come match giocato per il livello.
15. I premi rispettano il limite di 50 parole e sono assegnati secondo l'indice dell'elenco; lo staff risolve eventuali pari merito.
16. Il livello è aggiornato una sola volta per player e per ogni match giocato valido, con la stessa formula booking e uno storico riferito al match; il piazzamento non produce aggiornamenti aggiuntivi.
17. Il prezzo non attiva logiche di pagamento.