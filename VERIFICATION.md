# Vouch final-contract verification

Date: 2026-07-17  
Environment: production Next.js build, local Foundry execution, and Monad Testnet chain ID `10143`  
Result: local verification, final deployment, and multi-wallet reward flow passed

## Final Monad Testnet deployment

- Contract: [`0x0a47A1bC5e85f60Bd4accAd16BaA8c001de73AB7`](https://testnet.monadvision.com/address/0x0a47A1bC5e85f60Bd4accAd16BaA8c001de73AB7)
- Transaction: [`0xe5997f75d7999c93910f76915e63aac645b0d6d859a6743db4ab2101f626b102`](https://testnet.monadvision.com/tx/0xe5997f75d7999c93910f76915e63aac645b0d6d859a6743db4ab2101f626b102)
- Receipt: success at block `45706825`
- Runtime: 5,748 bytes, exact byte-for-byte match with the reviewed artifact
- Source verification: Sourcify `exact_match`

## Product flows covered

- Pact creation joins and funds the creator without generating a guest code.
- Every guest join commits a unique private attendance code.
- The host can enter a valid code to check in the bound guest wallet.
- Non-host wallets, wrong codes, cross-pact codes, duplicate check-ins, and closed windows are rejected.
- Guests retain a self-check fallback using their own code.
- Every checked-in participant, including the host, recovers their deposit and splits the no-show pool equally.
- A host-only check-in still triggers full refunds for everyone.
- If no guest checks in, every participant receives a full refund.
- Cancelled pacts let every participant claim their own refund.
- Failed recipient transfers do not block other claims or consume the failed claim.
- No camera, microphone, screen-capture, QR scanner, or recording API is used.
- The final flow was manually completed with three independent wallets on Monad Testnet.

## Automated checks

- `forge fmt --check`
- `forge test --fuzz-runs 1024 --summary`
- 31 contract tests passing: 21 unit, 6 adversarial/fuzz, and 4 stateful invariants
- 32,768 invariant action calls passing
- 100% contract line and function coverage
- `forge lint` reviewed; accepted timestamp warnings only
- `npm run lint`
- `npx tsc --noEmit`
- `npm run build`
- `npm audit --omit=dev`: zero known vulnerabilities
- Project-source secret and debug-artifact scans: clean
- Live Monad Testnet runtime rechecked against the local artifact: exact match

The full security reasoning and accepted limitations are recorded in [`AUDIT.md`](AUDIT.md).

## Required before launch

1. Verify mobile layout and wallet behavior on the hosted HTTPS application.
