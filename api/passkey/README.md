# Felles passnøklar

Éin passnøkkel per person, knytt til `lektorodd.no`, som verkar i alle appane. Denne mappa er kjelda. Kopier heile mappa uendra til `api/passkey/` i kvar app, og rett feil her, ikkje i kopiane.

| Fil | Innhald |
| --- | --- |
| `Passkeys.php` | Reglane: registrering, innlogging, eingongskodar |
| `handler.php` | Svarar på kall frå nettlesaren |
| `client.js` | Nettlesardelen, som frontenden importerer |
| `webauthn/` | [lbuchs/WebAuthn](https://github.com/lbuchs/WebAuthn) 2.2.0, uendra, MIT-lisens |

## Slik tek ein app det i bruk

1. Køyr `database/migration_passkeys.sql` frå admin, éin gong for alle appane.
2. Lag eit endepunkt, til dømes `api/auth/passkey.php`:

   ```php
   $passkeys = new Passkeys(Database::getInstance()->getConnection(), 'bokbad', 'https://bokbad.lektorodd.no');
   handlePasskeyRequest(
       $passkeys,
       getCurrentUserId(),            // den innlogga sjølv, ikkje barnet ein forelder handlar som
       fn() => requireCsrf(),
       function ($userId, $passkeyId) {
           // Hent brukaren, start økta og svar slik login.php gjer
           $_SESSION['passkey_id'] = $passkeyId;
           return ['user' => $user];
       }
   );
   ```

3. Kall `isValid($_SESSION['passkey_id'], $userId)` ved kvart kall når økta har ein `passkey_id`. Då blir ein mista telefon logga ut når nøkkelen blir fjerna i admin. Slett `passkey_id` når nokon loggar inn med passord.
4. Set `supports_passkey = 1` for appen i `platform_apps`. Då viser admin lenkja til han i meldinga med eingongskode.
5. Ta imot `#kode=` med `takeCodeFromAddress()`.

## Verd å vite

- `lektorodd.no` som domene kan ikkje endrast utan at alle må lage ny passnøkkel.
- Adressa i `new Passkeys(...)` må vere nøyaktig den appen har i nettlesaren. Andre underdomene blir avviste, sjølv om biblioteket godtek dei.
- Ein brukar som ikkje har bytt startpassordet, må ha eingongskode. Når koden er brukt, blir startpassordet gjort ubrukeleg.
- Native appar er ikkje støtta enno. Dei treng eigen opphavssjekk og filer under `https://lektorodd.no/.well-known/`.

Testane ligg i `tests/passkey/`.
