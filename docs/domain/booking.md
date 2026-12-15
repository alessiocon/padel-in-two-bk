# Dominio Booking

## Descrizione

Un booking rappresenta la prenotazione di un campo del club e gestisce i partecipanti, le squadre e l'eventuale registrazione del risultato.

## Obiettivo

Gestire disponibilità e ciclo di vita della prenotazione, mantenendo nel contesto Booking le regole su conferma, partecipazione e approvazione del risultato. La logica sportiva del punteggio e del vincitore è responsabilità del dominio [Match](match.md).

## Specifiche attuali

- Le prenotazioni create da un player iniziano `PENDING`; quelle create dallo staff iniziano `RESERVED`. Lo staff può confermare una richiesta. Le prenotazioni `RESERVED` possono restare senza partecipanti e senza match e non si chiudono automaticamente allo scadere dell'orario.
- Il booking gestisce squadre e partecipanti registrati o ospiti. Le squadre 1 e 2 sono identificate da `BookingTeam.teamNumber`; il database ne ammette al massimo una per lato. La formazione deve essere valida e pronta per avviare il match.
- Inviti e adesioni pubbliche seguono le autorizzazioni e le modalità configurate (`OPEN` o `APPROVAL_REQUIRED`). La formazione non può essere modificata quando il booking è `IN_PROGRESS`, `END` o `CANCELLED`; gli aggiornamenti concorrenti sono rilevati tramite `updatedAt`.
- Lo staff può avviare un booking `CONFIRMED` o un `RESERVED` creato dallo staff, una volta soddisfatti i requisiti sui partecipanti. Il booking passa a `IN_PROGRESS`; il termine della fascia oraria non lo conclude automaticamente.
- Un risultato può essere proposto durante `IN_PROGRESS`. Lo staff può registrarlo come accettato; un player accettato può proporlo e, in base alla presenza di player registrati nella squadra avversaria, la proposta richiede approvazione o viene accettata direttamente.
- `BookingMatch` conserva i metadati della proposta (proponente, stato e numero), non punteggio, vincitore o riferimenti duplicati ai lati. L'associazione ai lati si ricava dalle squadre del booking e dai rispettivi `teamNumber`.
- Il match sportivo viene creato alla prima proposta. Punteggio, stato sportivo, regole e vincitore sono persistiti in `matches` e `match_sets`, con lo stesso ID usato dall'associazione `booking_matches`.
- Un punteggio proposto resta provvisorio finché la proposta non viene accettata. Rifiuto e ritiro rimuovono il punteggio provvisorio ma mantengono lo stesso match, pronto per un'eventuale nuova proposta. L'accettazione completa il match e porta il booking a `END`.
- Salvataggio del match, metadati Booking, aggiornamento dei livelli e promozioni sono coordinati nella stessa transazione. Le promozioni sono applicate solo ai booking idonei, conclusi con risultato accettato e non annullati.

## Flusso

`PENDING` o `RESERVED` -> conferma, se necessaria -> `CONFIRMED`/`RESERVED` -> avvio `IN_PROGRESS` -> proposta del risultato -> accettazione -> `END`.

La prenotazione può essere annullata negli stati previsti dal dominio. L'annullamento non attribuisce un vincitore sportivo.

## Da implementare

L'integrazione del Tournament con il dominio Match condiviso è ancora pendente. Le specifiche e lo stato relativo sono raccolti in fondo a [Match](match.md).
