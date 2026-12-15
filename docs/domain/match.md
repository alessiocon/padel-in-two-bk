# Dominio Match

## Descrizione

Match rappresenta il ciclo di vita sportivo di un incontro: regole, set, punteggio e lato vincente. È un bounded context autonomo; attualmente è integrato con Booking.

## Obiettivo

Validare i risultati e mantenere una sola fonte di verità per lo stato sportivo e l'esito, lasciando a Booking le regole della prenotazione, dei partecipanti e dell'approvazione.

## Specifiche attuali

- Un match ha un ID, regole, punteggio, stato (`SCHEDULED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`) e, solo se completato, un vincitore rappresentato dal lato 1 o 2.
- Match non conserva ID di squadre. Il contesto che organizza l'incontro associa le proprie squadre ai due lati. Nel booking l'associazione è ricavata da `BookingTeam.teamNumber`.
- Il match può essere avviato solo da `SCHEDULED`. Può essere completato solo con un punteggio valido che determina un vincitore. Un match annullato non ha punteggio né vincitore.
- Le regole flessibili consentono di registrare i set disputati senza una soglia prefissata di set da vincere; sono ammessi al massimo nove set vinti per lato e il totale deve determinare un vincitore.
- Le regole vincolate definiscono i set da vincere e, opzionalmente, un limite con vittoria a due set di scarto. Non sono ammessi set successivi alla determinazione del vincitore.
- Il punteggio contiene almeno un set in sequenza. I game sono interi non negativi; ogni set deve avere un vincitore, che abbia totalizzato da 3 a 9 game.
- Nel flusso Booking il Match viene creato alla prima proposta con regole flessibili e avviato. La proposta salva il punteggio provvisorio lasciando il match `IN_PROGRESS` e senza vincitore definitivo; l'accettazione lo completa. Rifiuto e ritiro cancellano il punteggio provvisorio senza eliminare o sostituire il match.
- L'identità, le regole, il punteggio, lo stato sportivo e il vincitore sono persistiti in `matches` e `match_sets`. Booking conserva solo i propri metadati di proposta e approvazione in `booking_matches`.
- Le operazioni Match e Booking, e gli effetti collegati alla conclusione (livelli e promozioni), vengono salvati nella stessa transazione nel flusso Booking.

## Risoluzione

`SCHEDULED` -> `IN_PROGRESS` -> risultato provvisorio -> accettazione -> `COMPLETED`.

Se la proposta viene rifiutata o ritirata, il punteggio provvisorio viene rimosso e il match resta `IN_PROGRESS`, mantenendo l'identità per una nuova proposta. L'annullamento porta a `CANCELLED` e rimuove punteggio e vincitore.

## Da implementare: integrazione con Tournament

Il Tournament non usa ancora il Match condiviso: `TournamentMatch` e `TournamentMatchSet` mantengono una propria persistenza per stato, punteggio e vincitore. Restano da implementare e verificare:

- collegare gli incontri del tabellone al Match condiviso e lasciare al Tournament i dati specifici della competizione (fase, ordine, squadre, campo e programmazione);
- definire la mappatura delle squadre del torneo ai lati 1 e 2 e applicare le regole di punteggio previste per fase;
- gestire l'avanzamento nel tabellone e le correzioni del risultato, incluse le conseguenze quando un match successivo è già iniziato;
- definire no-show, ritiro e squalifica: annullamento senza vittoria sportiva, avanzamento dell'avversario e casi in cui non è possibile avanzare automaticamente;
- integrare gli aggiornamenti di livello e le statistiche per match, in modo idempotente e coerente con i risultati e l'avanzamento del torneo.
