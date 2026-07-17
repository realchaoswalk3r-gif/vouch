# Vouch final-contract internal security review

Date: 2026-07-17  
Scope: `src/Vouch.sol`, frontend contract integration, attendance-code handling, and production dependencies  
Reviewer: internal project review with Codex  
Status: final pre-publication review and testnet deployment verification complete

This is not an independent professional audit. Vouch is testnet-only.

## Result

No unresolved critical, high, medium, or low implementation vulnerabilities were found in the reviewed code. The attendance mechanism still has important social-trust and local-storage limitations documented below.

Reviewed contract fingerprint:

```text
144edf613a1012dc825796998f78999c5ec248b3fc1d3d2597d597d320d17683  src/Vouch.sol
```

Any contract change invalidates this result and requires another review.

## Monad Testnet deployment record

The reviewed final contract was deployed at [`0x0a47A1bC5e85f60Bd4accAd16BaA8c001de73AB7`](https://testnet.monadvision.com/address/0x0a47A1bC5e85f60Bd4accAd16BaA8c001de73AB7) in [transaction `0xe599…b102`](https://testnet.monadvision.com/tx/0xe5997f75d7999c93910f76915e63aac645b0d6d859a6743db4ab2101f626b102), block `45706825`. The transaction succeeded, the 5,748-byte deployed runtime matched the reviewed local artifact byte-for-byte, and Sourcify returned `exact_match`.

The earlier deployment at `0x01E927…Ea62` is superseded because its settlement logic excluded the host from no-show rewards.

## V2 design reviewed

- Every guest generates a random 16-character code from a 32-symbol alphabet: 80 bits of entropy.
- Only `keccak256(code)` is committed when the guest joins.
- The host enters a guest's code during the event window; the contract resolves the commitment to that guest's joined wallet.
- Only the pact creator can call host verification.
- A guest can check themselves in with their own code, preventing simple host withholding.
- The creator uses a separate creator-only self-check function and has no guest code.
- Every checked-in participant, including the creator, shares the no-show pool equally.
- If no guest checks in, all participants receive a full refund even when the creator checked in.
- Commitments must be nonzero and unique within a pact.
- Codes and commitment lookup mappings are scoped to a single pact.
- A raw code appearing in transaction calldata does not authorize wallet actions and cannot check in a different wallet.

## Verification performed

- Manual review of every external function, state transition, authorization check, and native-MON transfer
- Deposit accounting across creation, joining, cancellation, finalization, and claims
- Code commitment uniqueness, wrong-code, cross-pact, non-host, duplicate, and deadline-boundary tests
- Guest self-check and host self-check tests
- Reentrant and reverting recipient simulations
- 1,024 randomized settlement cases across 2–10 participants, arbitrary attendance, claim order, and stake size
- Four stateful invariants over 32,768 generated action calls
- 31 passing tests: 21 unit, 6 adversarial/fuzz, and 4 stateful invariants
- 100% contract line and function coverage; 99.41% statement and 97.30% branch coverage
- Foundry static lint review; only accepted `block.timestamp` warnings remain
- Optimized deployed runtime size: 5,748 bytes
- Frontend ABI and every contract write reviewed
- Frontend lint, TypeScript, and production build passing
- Production dependency audit: zero known vulnerabilities

The uncovered coverage item is the defensive `NotParticipant` branch inside `_checkIn`. All public callers either target the always-joined creator, resolve a guest from a stored participant commitment, or first validate the caller's participant commitment. No public path can reach that branch with a non-participant.

## Accepted design limitations

### A-01 — Codes are not proof of physical attendance

A guest can send their code to the host remotely, and a host can verify it without seeing the guest. Vouch is a social coordination tool, not an attendance oracle.

### A-02 — Host and guest collusion remains possible

A colluding host and guest can create a valid onchain check-in. Pacts should be used only among people who already share basic social trust.

### A-03 — The host has a reward incentive

A checked-in host now receives the same no-show bonus as every checked-in guest. This rewards the organizer, but it also gives the host an economic preference for no-shows. Guests retain a direct self-check path, so the host cannot block a guest who still has their code. The no-guest full-refund safeguard prevents the host from checking in alone and taking the entire pool.

### A-04 — Guest codes depend on local browser storage

The guest code is generated before the join transaction and saved under the pact ID and wallet address in that browser. This protects the code from being published onchain before use, but the blockchain cannot recover it. Clearing browser data or changing devices before check-in can make the code unavailable. The app removes it after observing a successful check-in.

### A-05 — Host withholding is mitigated, not eliminated operationally

A guest who still has their code can self-check during the event window, so the host cannot cryptographically block them. The guest must still act before the deadline. If no guest checks in, everyone receives a full refund.

### A-06 — Revealed codes become public

The code is visible in calldata when host or guest check-in is submitted. At that point it can identify the corresponding commitment, but only the host or the already-bound guest wallet can use it, and duplicate check-in is rejected.

### A-07 — Validator timestamp influence

Deadlines use `block.timestamp`. Small validator-controlled variation is acceptable for human-scale event windows but not for second-level timing guarantees.

### A-08 — Recipient contracts can reject their own payout

Claims use a pull model, so a reverting recipient cannot block other users. Its own claim remains unconsumed and can be retried after the recipient accepts native MON.

### A-09 — Forced MON cannot be recovered

MON forced into the contract outside its payable entry points is not assigned to a pact and has no administrative recovery path. This cannot reduce participant balances; the absence of an owner withdrawal is intentional.

## Invariants checked

1. Contract balance plus successful claims equals all accepted deposits.
2. Participant count never exceeds capacity or falls below attendee count.
3. Accepted deposits equal `stake × participantCount`.
4. A host reward is possible only after at least one guest checks in; otherwise the pact refunds everyone.
5. A depleted reward-claimant count cannot retain a reward pool.
6. A failed transfer does not consume the claim.
7. Successful settlement distributes every assigned deposit, including rounding remainder.

## Remaining before launch

1. Verify the hosted HTTPS build with Rabby on desktop and mobile.
2. Re-run the automated checks after any later code change.
3. Re-run this review after any contract change.

## Final pre-publication rerun

Completed on 2026-07-17. Formatting, 31 contract tests, 1,024 settlement fuzz cases, 32,768 invariant action calls, coverage, lint, TypeScript, the optimized production build, and the production dependency audit all passed. The live Monad Testnet runtime again matched the reviewed local artifact exactly. The project-source secret and debug-artifact scans were clean.

The final three-wallet create, join, check-in, settlement, and claim flow was also completed successfully on Monad Testnet.
