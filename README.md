# Vouch

**Put a deposit behind the plan.**

Vouch is a testnet-only refundable attendance-deposit app for plans with friends. A host creates a pact, everyone locks the same amount of testnet MON, and everyone who checks in—including the host—recovers their deposit plus an equal share of deposits left by no-shows.

## How it works

1. The host creates a plan and locks a deposit.
2. A guest joins with the same deposit and receives a unique attendance code.
3. At the event, the guest shows that code to the host.
4. The host enters the code to check the guest in onchain. A guest can also check themselves in as a safety fallback.
5. After check-in closes, anyone can finalize and eligible participants claim.

The host shares the no-show pool only if they check in. If no guest checks in, everyone can claim a full refund, preventing a host from checking in alone and taking guest deposits.

## Current status

- Final attendance-code and shared-reward contract complete
- 31 Foundry tests passing: 21 unit, 6 adversarial/fuzz, and 4 stateful invariants
- 1,024 randomized settlement cases and 32,768 invariant action calls passing
- 100% contract line and function coverage
- Frontend lint, TypeScript, production build, and production dependency audit passing
- Final contract deployed and source-verified on Monad Testnet
- Final pre-publication internal audit rerun passing
- Three-wallet end-to-end test passing on Monad Testnet
- Hosted application live on Vercel

Live app: [vouch-taupe-alpha.vercel.app](https://vouch-taupe-alpha.vercel.app)

Repository: [github.com/realchaoswalk3r-gif/vouch](https://github.com/realchaoswalk3r-gif/vouch)

Final contract: [`0x0a47A1bC5e85f60Bd4accAd16BaA8c001de73AB7`](https://testnet.monadvision.com/address/0x0a47A1bC5e85f60Bd4accAd16BaA8c001de73AB7)

The previous contract at `0x01E927…Ea62` is superseded because it excluded the host from no-show rewards.

The old QR-based V1 contract at `0xCeDa…2794` is superseded and incompatible with the current frontend.

## Trust model and limitations

Vouch enforces deposits and settlement rules. It does **not** prove physical attendance.

- A guest can send their attendance code to the host remotely.
- A host can collude with a guest or verify somebody who is not physically present.
- A guest code is stored only in the browser where it was generated until check-in. Losing that browser data means the code cannot be recovered from the blockchain.
- Revealed attendance codes are public in transaction calldata, but they do not grant wallet access and cannot check in another wallet.
- Small validator influence over `block.timestamp` is accepted for human-scale event windows.
- The contracts have not been independently audited and must not be used with real-value funds.

The internal review is documented in [`AUDIT.md`](AUDIT.md). It is not an independent professional audit.

## Stack

- Next.js, React, TypeScript
- wagmi, viem, TanStack Query
- Solidity, Foundry, OpenZeppelin `ReentrancyGuard`
- Monad Testnet, chain ID `10143`

## Local setup

Requirements: Node.js 20+, npm, and Foundry.

```bash
npm install
git submodule update --init --recursive
forge test
npm run lint
npm run build
cp .env.example .env.local
```

The template includes the final verified address. Start the app:

```bash
npm run dev
```

## Contract deployment

The deployment script uses Foundry's encrypted keystore. Never place a private key in the repository or command history.

```bash
forge script script/DeployVouch.s.sol:DeployVouch \
  --rpc-url https://testnet-rpc.monad.xyz \
  --account vouch-deployer \
  --broadcast
```

Deployment transaction: [`0xe599…b102`](https://testnet.monadvision.com/tx/0xe5997f75d7999c93910f76915e63aac645b0d6d859a6743db4ab2101f626b102)

## Changing the product name

The public brand is independent from the contract implementation:

```text
NEXT_PUBLIC_PRODUCT_NAME=Your New Name
NEXT_PUBLIC_PRODUCT_MARK=YN
```

## Contract protections

- Exact deposits only
- Maximum ten participants
- Ordered and immutable deadlines
- Unique per-guest code commitments within each pact
- Host-only guest verification plus guest self-check fallback
- Duplicate joins and check-ins rejected
- All checked-in participants, including the host, split no-show deposits equally
- Full-refund safeguard when no guest attends, even if the host checks in
- Permissionless finalization
- Full-refund fallback when no guest checks in
- Pull-based cancellation refunds
- Checks-effects-interactions and reentrancy protection
- No owner, admin withdrawal, upgrade proxy, or platform fee

## Repository map

```text
app/                    Next.js routes and global styling
components/             Wallet, pact, creation, and verification interfaces
lib/                    Chain, ABI, attendance-code, and formatting helpers
src/Vouch.sol           Escrow, attendance, and settlement contract
test/                   Unit, adversarial, fuzz, and invariant tests
script/                 Monad deployment script
```

## Submission checklist

- [x] Complete and internally audit attendance-code V2
- [x] Deploy and verify the final contract on Monad Testnet
- [x] Repeat the automated audit before publishing the repository
- [x] Test V2 with at least three independent wallets
- [x] Deploy the frontend
- [x] Add public app, repository, and contract links
- [ ] Add the final hackathon demo link
