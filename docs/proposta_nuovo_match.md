# Proposta: match come contesto autonomo

## Obiettivo

Modellare il match una sola volta, indipendentemente dal fatto che nasca da un booking, da un torneo o da un futuro contesto. Il match interpreta la propria configurazione, valida l'incontro e determina l'unico vincitore di una partita completata. Un match annullato non ha vincitore sportivo; il contesto organizzatore gestisce le conseguenze dell'annullamento.

La direzione è coerente con il monolite modulare e con DDD adottati dal progetto. L'autonomia non richiede un microservizio: si propone un modulo NestJS `match` con dominio, applicazione, infrastruttura e presentazione propri. Il dominio rimane indipendente da NestJS e dalla persistenza.

Questa proposta recepisce le decisioni riportate nelle risposte in fondo al documento e aggiorna le [specifiche torneo](domain/tournament.md). I dettagli implementativi ancora da definire sono indicati nel piano.

## Situazione attuale

- `BookingMatch` contiene punteggio, vincitore e dati di proposta e accettazione del risultato; il booking è associato al massimo a un match.
- `TournamentMatch` contiene punteggio, vincitore e stato, ma anche torneo, turno e posizione nel tabellone. I due modelli hanno tabelle e set distinti.
- Il booking importa `MatchFormat` dal dominio torneo. Le rispettive validazioni del punteggio sono separate e divergono: per esempio, il booking richiede esattamente tre set per `BEST_OF_3`, mentre il torneo ne consente al massimo tre e determina il vincitore in base ai set vinti.
- Il modello torneo attuale prevede solo `SINGLE_SET` e `BEST_OF_3`. In precedenza il punteggio memorizzava un flag `tieBreak`; ora il tie-break è inferito da uno scarto di un game e il flag viene rimosso dalle API e dalla persistenza. Non sono ancora implementate le regole complete di punto d'oro e spareggio descritte dalla specifica; anche il supporto a un numero configurabile di set va realizzato.
- Alla conferma del risultato del booking, il salvataggio, l'aggiornamento dei livelli e l'assegnazione delle promozioni sono oggi coordinati nella stessa unità di lavoro. `PlayerLevelHistory` fa riferimento separatamente a `BookingMatch` e `TournamentMatch`.
- La specifica del torneo descrive funzionalità più ampie del modello attuale, tra cui fasi, esiti amministrativi e regole configurabili. Non vanno considerate già implementate.



## Confini proposti

### Match

Un nuovo aggregate root `Match` possiede:

- identità e ciclo di vita dell'incontro, separato dagli stati di prenotazione e di approvazione;
- due lati avversari e i partecipanti effettivi, rappresentati senza dipendere dalle entità squadra di booking o torneo;
- regole effettive dell'incontro, formato, punteggio, set ed eventuali spareggi;
- risultato sportivo validato con un vincitore e un perdente per ogni match completato;
- annullamento distinto da un risultato giocato, senza punteggi o vittorie inventati;
- invarianti comuni: transizioni valide, avversari distinti, coerenza di regole e punteggio e nessun pareggio finale.

In caso di no-show (`shadow`), ritiro o squalifica il match viene annullato. Il contesto registra motivo, lato e, quando noto, player interessato e decide le conseguenze: nel torneo può far avanzare l'avversario senza attribuirgli una vittoria sportiva nel match. Se entrambe le squadre sono assenti, si ritirano o sono squalificate il match è annullato senza vincitore; l'avanzamento non è automatico. I match annullati non aggiornano il livello.

Si propone che la modalità e le eventuali regole vincolanti siano fissate sul match prima dell'inizio, in modo che modifiche successive alla configurazione del torneo non alterino retroattivamente il risultato. In modalità flessibile le impostazioni indicative non impediscono di registrare i set scelti dai giocatori tra quelli effettivamente disputati.

#### Formato e regole condivise

La fonte funzionale di partenza è la [specifica torneo, TOR-005](domain/tournament.md#tor-005--regole-dei-match), non l'attuale implementazione del torneo. Le regole comuni descritte dalla specifica devono diventare capacità del dominio match, senza dipendenze dal torneo. Il codice esistente serve a valutare eventuali riusi e migrazione, non a limitare il comportamento richiesto.

Il modello comune supporta due modalità, selezionate dal contesto senza duplicare il match:

- **Vincolata:** i match del tabellone rispettano la struttura e le regole configurate per la fase. Il torneo ne verifica il rispetto prima della conclusione; il match valida l'esito e determina il vincitore.
- **Flessibile:** per booking, preliminari e match di spareggio i giocatori scelgono quali set effettivamente giocati registrare, anche quando il loro numero differisce da quello inizialmente previsto. Per esempio, un booking previsto su tre set può riportarne cinque. Non occorre configurare una regola dedicata per ogni match preliminare o di spareggio.

Nella modalità vincolata l'utente configura una soglia da 1 a 9 **set da vincere**, non un numero totale di set da giocare; `BEST_OF_3` non è un formato autonomo. La fase stabilisce se vince chi raggiunge per primo la soglia oppure se occorre un vantaggio di due set, con un limite massimo configurabile. Raggiunto tale limite, vince chi vi arriva per primo anche senza due set di vantaggio. Per esempio, con soglia 3 e limite 4, nella modalità a vantaggio 3-2 non conclude il match; 4-3 lo conclude. I set non possono proseguire dopo che le regole hanno determinato il vincitore.

In modalità flessibile le impostazioni iniziali sono indicative. Il punteggio registrato non può superare nove set vinti per squadra: il massimo conclusivo è 9-8 o 8-9. Se sul campo il risultato supera il limite, per esempio 12-11, i giocatori scelgono quali set inserire per riportare un risultato entro il limite, per esempio 9-8. Il match valida i dati ricevuti e determina il vincitore; non seleziona né ricostruisce i set esclusi. Le statistiche di set e game sono calcolate sui dati registrati e possono quindi non rappresentare tutti quelli disputati.

Il dominio comune deve supportare le regole richieste dalla specifica torneo: numero di set; spareggio con set aggiuntivo, tie-break decisivo con obiettivo configurabile o game secco; punto d'oro applicabile al game, al tie-break o a entrambi. Il totale dei game non è una modalità di spareggio. Il match valida la coerenza del punteggio e distingue un risultato incompleto da un esito conclusivo; la modalità flessibile non impone la struttura inizialmente prevista.

Per booking e torneo un match giocato e completato determina sempre un solo vincitore. Se il punteggio non consente di determinarlo, il match non può essere concluso e segnala che occorre risolvere la parità. Nella modalità vincolata si applicano soglia, vantaggio e altri spareggi configurati; nella modalità flessibile si registrano i set scelti dai giocatori entro il limite. L'annullamento non è un pareggio né un risultato giocato.

Il match può esporre campo e orario associati all'incontro, ma non decide da solo disponibilità o diritto di utilizzo del campo: queste verifiche appartengono al contesto che organizza l'incontro e ai servizi competenti. Un match di torneo senza campo resta programmato e non può iniziare, come richiesto dalla specifica.

### Booking

Il booking continua a gestire prenotazione, campo e fascia oraria, disponibilità, partecipazione, permessi, proposta/accettazione/rifiuto del risultato e promozioni. Mantiene un riferimento opzionale al `matchId` e, quando un match esiste, associa i propri team ai suoi lati. Una prenotazione riservata dallo staff può non avere match né partecipanti e resta `RESERVED` anche dopo la fascia oraria, senza effetti sportivi. Il termine della fascia non conclude automaticamente un eventuale match ancora senza risultato.

Nel flusso previsto, dopo l'accettazione della prenotazione e la presenza dei giocatori, il club avvia il match. Da quel momento giocatori o club possono inserire il risultato. Una proposta non è automaticamente un risultato definitivo: il match ne controlla l'esito e il booking gestisce le approvazioni previste, inclusa l'accettazione dell'altra squadra. Solo la conclusione delle approvazioni rende definitivo il risultato e attiva gli effetti previsti. Un rifiuto o una nuova proposta non devono produrre vittorie o aggiornamenti di livello definitivi. Un risultato booking definitivo non è correggibile.

Il booking può continuare a includere partecipanti non registrati, comportamento da preservare nella migrazione. Occorre definire una rappresentazione dei partecipanti del match che non richieda sempre un `playerId` e conservi i dati storici necessari, senza introdurre dipendenze dal modello `BookingPlayer`.

### Tournament

Il torneo mantiene iscrizioni e squadre, fasi e gironi, calendario, posizione nel tabellone, qualificazioni, classifiche, premi, autorizzazioni e regole di avanzamento. Ogni incontro di una fase si riferisce a un `matchId` e collega le squadre del torneo ai lati del match.

Il torneo imposta le regole effettive del tabellone ereditando quelle generali e applicando le eventuali personalizzazioni della fase; per preliminari e spareggi usa la modalità flessibile. Dopo l'avvio il risultato viene inserito alla fine dell'incontro: il torneo verifica gli eventuali vincoli della fase e, se il risultato non è conforme, restituisce un errore che ne spiega le cause. Se è conforme, affida al match comune la determinazione del vincitore. Usa quindi l'esito per applicare le proprie policy: avanzamento, classifiche e limitazioni alle correzioni. Un risultato è correggibile solo prima dell'inizio del match successivo nel calendario; la correzione deve aggiornare anche classifiche, statistiche e livelli interessati. Non delega al match il blocco del tabellone o la regola del match successivo nel calendario.

La creazione di un incontro può precedere la definizione dei partecipanti o del campo. In tal caso il match resta programmato e incompleto; non può iniziare finché non soddisfa sia le invarianti comuni sia quelle del torneo.

### Player e integrazioni

`Player` resta responsabile di livello e statistiche. Il risultato del match è un fatto disponibile ai contesti interessati:

- nel booking si preserva l'aggiornamento alla conferma del risultato, con le regole esistenti;
- nel torneo ogni match giocato valido, compresi preliminari e spareggi, aggiorna il livello usando la stessa formula del booking;
- il piazzamento non modifica il livello e non si applica un aggiornamento aggregato a fine torneo;
- match annullati e non disputati non entrano nel calcolo; ogni risultato valido è applicato una sola volta per player e match.

## Modello e comunicazione

Il match usa identificativi propri dei lati; booking e torneo mantengono le corrispondenze con le proprie squadre. Per ogni lato si conserva una fotografia dei partecipanti rilevanti e della loro identità, anche quando il player non è registrato. Il momento in cui la fotografia diventa immutabile va definito per ciascun flusso; le modifiche successive non devono riscrivere la storia di un incontro già disputato.

I contesti invocano casi d'uso applicativi del modulo match tramite contratti espliciti, senza importare aggregate o repository di un altro contesto. Eventi di dominio possono comunicare fatti come risultato confermato, esito amministrativo o correzione; gli eventi devono includere almeno identificativo del match, versione del risultato e dati necessari ai consumatori, senza imporre a `Match` conoscenza di booking o torneo.

Il flusso previsto è: il contesto imposta le regole effettive; il match valida il punteggio e determina il vincitore, oppure viene annullato; il contesto applica le conseguenze di propria competenza. Nel booking la proposta rimane provvisoria fino all'accettazione prevista, poi il risultato definitivo attiva gli effetti del booking. Nel torneo un risultato valido aggiorna i dati della fase e il livello dei player; il torneo gestisce separatamente le conseguenze di un annullamento. Un futuro contesto può aggiungere il proprio flusso senza modificare il dominio match per conoscere quel contesto.

Le operazioni che richiedono una decisione immediata, come autorizzazione, disponibilità e blocco delle correzioni, devono essere validate nell'orchestrazione prima della modifica; un evento asincrono successivo non basta a far rispettare l'invariante. Per le operazioni concorrenti servono controllo di versione e confini transazionali espliciti.

Non sostituire la transazione esistente del booking con soli eventi in memoria: prima decidere quali effetti debbano rimanere atomici. Dove si sceglie la consistenza eventuale, pubblicare in modo affidabile dopo il commit, per esempio con transactional outbox, e prevedere retry, elaborazione idempotente, ordine/versione, monitoraggio e recupero. Una consegna duplicata o una correzione non devono duplicare livelli o promozioni.

## Piano d'azione

1. **Definire il contratto.** Partire dalla specifica torneo e dalle decisioni in questo documento; definire stati, annullamento, modalità vincolata e flessibile, soglia da 1 a 9 set da vincere, vantaggio e limite configurabile, spareggi e contratti di correzione. Precisare i dettagli di punteggio non ancora specificati, senza ricondurre il modello a `BEST_OF_3`.
2. **Progettare il modulo match.** Definire aggregate root, value object di regole e punteggio, lati, partecipanti, esiti, errori di dominio ed eventi. Stabilire ciclo di vita, versionamento, snapshot e responsabilità di campo e orario. Aggiornare la documentazione architetturale dei bounded context quando la proposta sarà approvata.
3. **Implementare e verificare il dominio comune.** Aggiungere casi d'uso e persistenza senza collegare subito tutti i flussi. Testare soglia da 1 a 9 set da vincere, vantaggio di due set e limite, modalità flessibile con cinque set rispetto ai tre previsti e massimo 9-8, parità non conclusiva, vincitore, tie-break, punto d'oro, risultati incompleti e annullamenti, inclusa l'assenza di campo.
4. **Integrare il booking.** Collegare la proposta e la sua accettazione al match condiviso, mantenendo autorizzazioni, risposte API e comportamento dei partecipanti non registrati. Preservare atomicità e idempotenza di risultato, livelli e promozioni; testare rifiuti, ripetizioni, concorrenza ed errori parziali.
5. **Integrare il torneo e la disponibilità.** Separare dati di fase e tabellone dal match, associare squadre e lati e applicare policy di calendario, correzione e avanzamento. Partire da `hasOverlappingBooking`, che oggi controlla soltanto booking attivi, ed estendere la verifica a riserve torneo e match, in entrambe le direzioni e con protezione dalle scritture concorrenti.
6. **Unificare livello e statistiche.** Generalizzare il calcolo booking per ogni match giocato di entrambi i contesti, con storico riferito al match comune e idempotenza per player e match. Per correzioni torneo ricalcolare in modo coerente risultati, livelli e statistiche successivi eventualmente influenzati, anche di altri player; testare concorrenza e ripetizioni.
7. **Rimodellare dati e API.** Progettare schema e contratti per il nuovo modello senza obbligo di compatibilità. Convertire match, set, partecipanti e storico esistenti, conservando una mappatura verificabile; individuare e riconciliare esplicitamente dati non validi o ambigui, senza scartarli silenziosamente.
8. **Verificare il passaggio.** Provare la migrazione su dati rappresentativi, confrontare risultati e storici, testare backup e ripristino e impedire scritture concorrenti durante la conversione. Rimuovere i vecchi percorsi dopo la verifica, senza imporre una finestra di compatibilità API.

## Criteri di completamento

- Uno stesso dominio match determina ed espone l'esito secondo le regole configurate per booking e torneo, senza conoscere le loro entità; ciascun contesto gestisce le proprie conseguenze di fine match.
- Le API consentono di configurare una soglia da 1 a 9 set da vincere e, se previsto, il vantaggio di due set con limite configurabile; booking, preliminari e spareggi possono usare la modalità flessibile. Le regole comuni supportano punto d'oro, vantaggio di due punti, tie-break e spareggi.
- In modalità flessibile si possono registrare cinque set anche se ne erano previsti tre; si registrano al massimo nove set vinti per squadra e il massimo conclusivo è 9-8 o 8-9. I giocatori scelgono i set da registrare; un risultato che non determina un vincitore non può concludere il match.
- Un risultato torneo non conforme alle regole vincolate viene rifiutato con un messaggio che ne spiega le cause.
- Una proposta booking rifiutata non produce un risultato definitivo; l'accettazione produce una sola volta gli effetti previsti.
- Un match annullato è distinguibile da un match giocato e non aggiorna il livello; il contesto gestisce le conseguenze dell'annullamento.
- Ogni match giocato valido di booking o torneo applica una sola volta la stessa formula di livello; una correzione torneo ricalcola gli effetti dipendenti.
- Le regole di fase, il calendario, il campo e i limiti di correzione del torneo sono rispettati anche in presenza di operazioni concorrenti.
- La migrazione conserva dati, riferimenti e significato degli storici, con anomalie riconciliate e ripristino verificato.
- Test di dominio, integrazione e migrazione coprono anche retry, duplicazioni e correzioni.

## Dettagli chiariti

La soglia vincolata indica i set da vincere, non i set totali. L'eventuale vantaggio di due set ha un limite configurabile, al quale vince chi arriva per primo. In modalità flessibile i giocatori scelgono i set da registrare entro il limite di nove vittorie per squadra; il match valida il risultato ricevuto senza scegliere automaticamente quali set escludere.

## RISPOSTE AI NUOVI DETTAGLI
indica il numero di set a cui arrivare per vincere ma ad esempio se si deve arrivare a 3 e si è a 2-2 allora qui entrano in gioco le impostazioni del torneo che controllano se bisogna continuare con il +2 o è sempre a chi arriva prima a 3 , ovviamente il +2 non è all'infinito infatti ci sara nelle inpostazioni fino a quando si potra andare avanti con il +2 e da li si setta il tutto, ma come mi aspetto per il booking lo stesso per il torneo quindi il risultato viene inserito alla fine e il torneo deve solo accertarsi che quel risultato sia conforme alle regole precedentemente assegnata e nel caso in cui non fosse, mandare un messaggio di errore che spiega le cause, in modalita flessibile invece diamo un limite di 9 set giocati a testa quindi il massimo sarà 9-8 o 8-9 eventuali spareggi +2 se li gestiscono in campo ad esempio se finisce 12-11 inseriranno lo stesso 9-8

## Risposte ai dettagli da chiarire

mi aspetto che in un match partito da una prenotazione ma cosi come in un match di un torneo si avvia il match e successivamente si segnano i punteggi, se si definisce una regola o una struttura ad esempio 1 , 3 , 5 set allora ci si aseptta che quella struttura venga rispettata ma queste configurazioni in realtà sono più utili per un torneo perché essendo strutturato in maniera tale da dare a tutti la stessa esprienza ci sta qche si diano dei paletti che devono poi essere rispettati, per un booking invece si ha un limite temporale e può capitare che un impostazione di un set troppo lungopossa dare probloemi perche non si riesce a finire, poi per il punto de oro o meno, spareggio ecc, questo può venire gestito tranquillamente dalle squadre ma è bene settarlo, senza pero dare un limite concreto, quindi è preferibile inserire anche un impostazione variabile, ovvero per booking le impostazioni possono anche essere baypassate ad esempio la partita era alla meglio di 3 ne sono stati fatti 5 di set e si inseriscono tutti e 5, il match deve solo riuscire a stabilire un vincitore e qual'ora vede dei punti pari allora avverte che non si riesce a chiudere il match, quindi io queste impostazioni e logiche le metterei più lato torneo dove una struttura rigida e fissa e fondamentale, il flusso che mi aspetto è:

match per booking -> utente prenota -> il club accetta la prenotazione -> tutti i giocatori ci sono e si presentano -> il club avvia il match -> da questo momento i giocatori o il club possono inserire il risultato -> il match controlla che non ci siano spareggi da fare -> si accetta la proposta (se viene dal player) -> si accetta la proposta dall'altra squadra.

match per tournament -> lo staf crea un match preliminare o di scaletta -> il match si avvia e quindi si disputa -> il torneo controlla che tutti i parametri vengono rispettati -> se i parametri vengono rispettati il torneo passa i valori al match che poi decreta il vincitore -> decretato il vincitore il match passa il risultato al torneo -> il torneo aggiorna il proprio stato e se è il caso crea il prossimo match

in base a questa risposta valuta se ha ancora senso tenere divisi i matchper un booking e per il torneo o e preferibile unire le cose per non duplicare il codice


## Risposte originali alle domande

Le risposte seguenti sono conservate come riferimento; le decisioni recepite sono integrate nelle sezioni precedenti.
1. il totale di set li può scegliere l'utente fino ad un massimo di 9 set, in general non esiste un pareggio, ma in casp di no-show, squalifica o altro, si prevede che il match venga annullato, sarà poi il contesto booking o tournament a rappresentare e gestire la cosa, anche per booking non esiste un pareggio dev'esserci un vincitore e dunque previsto lo spareggio che verà settato dall'utente se punto de oro o al raggiungimento di +2 punti, il bast_of_3 non ha più senso di esistere se è l'utente a gestirsi i set, i risultati storici verranno rimodellati al fine di rientrare in quelli nuovi

2. il match viene annullato se entrambe le squadre sono assenti, si ritirano o sono squalificate, al momento non mi viene nessun esito senza vincitore

3. i player di un torneo sono di sicuro registrati, ma può capitare che in booking un player è visto come ospite in quel caso si conserva la struttura di teambooking, le variazioni o posti vacanti si possono gestire come adesso nel booking.

4. un risultato definitivo di un booking non mi aspetto che possa essere corretto, entre per un torneo un risultato può essere corretto fino a quando il match successivo non è ancora iniziato

5. l'assenza di sovraposizioni in questo momeno viene gestita da una chiamata al db che si occupa proprio di questo hasOverlappingBooking che si trova nel modulo di booking

6. la formula del torneo non va più confermata cosi com'è ma ci atteniamo alla formula che utilizza anche un match di booking cosi da essere il meno generali possibile, quindi confermo la regola di booking che va utilizzata anche per ogni match di tournament preliminare o meno che sia, è sempre un dato in più che può essere utilizzato per calcolare il reale livello di un giocatore

7. al momento non mi preoccupo di restare compatibili ma più che altro mi proccupo della creazione di una struttura solida per incorporare una corretta gestiuone dei match a 360 gradi e poi utilizzare questa logica dei match ed estenderla ad altri componenti quindi se c'è da stravolgere facciamolo ora prma che il progetto diveti troppo grande e limitante da questo punto di vista