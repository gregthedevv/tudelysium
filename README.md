# The Ughly Duck — mint site

111 ERC-721 ducks (symbol **TUD**) on **Elysium mainnet** (Kinetiq, chain ID `99901`), minted in three phases:

| Phase | Ducks | Price | Max per wallet | Who |
| --- | --- | --- | --- | --- |
| 1 Free mint | 10 | free | 1 | free mint list |
| 2 Whitelist | 50 | 0.1 HYPE | 2 | whitelist |
| 3 Public | the rest (51+) | 0.25 HYPE | 2 | everyone |

- Contract: [`public/contracts/UghlyDuck.sol`](public/contracts/UghlyDuck.sol) (OpenZeppelin 5.1 ERC-721 + Ownable, vendored next to it)
- Tests: [`test/UghlyDuck.t.sol`](test/UghlyDuck.t.sol) (Foundry; GitHub Actions runs them on every contract change)
- Web: React + Vite + Tailwind (`src/`), wallet-only sign-in with two confirmations, Elysium network switch
- Owner tools: `/deploy.html` (compile, deploy and manage from your wallet, works in a phone wallet browser)

## What the contract does

| Function | Who | Effect |
| --- | --- | --- |
| `mint(quantity)` | anyone | mints in the active phase: checks the list (free/whitelist), phase cap, per-wallet cap and exact price |
| `setPhase(0–3)` | owner | 0 closed (start), 1 free mint, 2 whitelist, 3 public — one phase at a time |
| `setAllowlist(phase, addresses, bool)` | owner | add / remove wallets on the free mint (1) or whitelist (2) list |
| `setPhaseConfig(phase, price, maxPerWallet, cap, listOnly)` | owner | change a phase's settings |
| `ownerMint(to, quantity)` | owner | free mint for team or giveaways, capped by max supply only |
| `setHiddenURI` / `setBaseURI` / `lockMetadata` | owner | hidden metadata, reveal, freeze forever |
| `withdraw(to)` | owner | send the mint proceeds (HYPE) to an address |
| `mintInfo(user)` | view | phase, minted, price, limits and the user's eligibility in one call |

Per-wallet limits count per phase. Unminted free/whitelist ducks roll over to public. Token ids run 1…111;
the owner can **never** raise the supply. Not independently audited.

## 1. Deploy (from your phone)

1. Open `https://<your-domain>/deploy.html` **inside your wallet app's browser** (MetaMask, Rabby, OKX…), on Elysium with a little HYPE for gas.
2. **Connect** → **Compile** → check the values (The Ughly Duck, TUD, 111 and the three phase rows) → **Deploy contract**. Copy the address.
3. Vercel → Project → **Settings → Environment Variables**: `VITE_NFT_CONTRACT` = that address → **Redeploy**.
4. Back on `/deploy.html` → step 4: paste wallets → **Add to Free mint list** / **Add to Whitelist**, then **Start Free mint**,
   later **Start Whitelist**, then **Start Public**.

Optional: verify the contract on the Elysium explorer (Blockscout) → **Verify & Publish** → *Solidity (Standard JSON input)*,
compiler `v0.8.24+commit.e11b9ed9`, upload the file from **Download verification JSON**, paste the constructor
arguments shown after deploy.

## Whitelist entries (Google Sheet)

The Whitelist section's tasks collect an X reply link and a wallet. Entries go to a Google Sheet:

1. Create a Google Sheet → **Extensions → Apps Script** → paste [`scripts/whitelist-sheet.gs`](scripts/whitelist-sheet.gs) → Save.
2. **Deploy → New deployment → Web app**, *Execute as: Me*, *Who has access: Anyone* → copy the `/exec` URL.
3. Vercel → **Environment Variables**: `VITE_WL_ENDPOINT` = that URL → **Redeploy**.

After changing the script, use **Deploy → Manage deployments → ✏️ → Version: New version → Deploy** (the URL stays the same).
Opening the URL in a browser shows `{"ok":true,"status":"ready"}` when it's live.

Until it's set, the Submit entry button stays grey. Each wallet gets one row (time, wallet, reply link, tasks).
Check the reply links by hand. To draw 50 at random, add a column `=RAND()` next to the entries, sort by it, and take
the first 50; then add those wallets on `/deploy.html` → **Add to Whitelist**.

## 2. Artwork and reveal

Before reveal every duck shows `public/metadata/hidden.json` (a "Revealing soon" card).

To reveal, upload one JSON per token, named `1.json` … `111.json`, each like:

```json
{ "name": "The Ughly Duck #1", "description": "…", "image": "https://<host>/images/1.png", "attributes": [] }
```

They can live in this repo (`public/metadata/` + `public/images/`) or on IPFS. Then on `/deploy.html` → **Reveal**
with the folder URL ending in `/` (e.g. `https://<your-domain>/metadata/`). When everything looks right, **Lock metadata**.

## 3. Logo

The logo is `src/assets/logo.jpg` (navbar, cards); the tab icons are `public/favicon.png` and `public/apple-touch-icon.png`.

## Run locally

```bash
npm install
cp .env.example .env.local   # set VITE_NFT_CONTRACT
npm run dev
```

Contract tests:

```bash
git clone --depth 1 https://github.com/foundry-rs/forge-std lib/forge-std
forge test -vvv
```
