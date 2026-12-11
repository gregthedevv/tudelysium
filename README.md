# The Ugly Duck — mint site

111 ERC-721 ducks (symbol **TUD**) to mint, plus ducks #112–121 minted to the owner in the deploy transaction (121 tokens in total) on **Elysium mainnet** (Kinetiq, chain ID `99901`), minted in three phases:

| Phase | Ducks | Price | Max per wallet | Who |
| --- | --- | --- | --- | --- |
| 1 Free mint | 10 | free | 1 | free mint list |
| 2 Whitelist | no cap (rest of supply) | free | 1 | whitelist |
| 3 Public | the rest (51+) | 0.25 HYPE | 1 | everyone |

- Contract: [`public/contracts/UghlyDuck.sol`](public/contracts/UghlyDuck.sol) (OpenZeppelin 5.1 ERC-721 + Ownable, vendored next to it)
- Tests: [`test/UghlyDuck.t.sol`](test/UghlyDuck.t.sol) (Foundry; GitHub Actions runs them on every contract change)
- Web: React + Vite + Tailwind (`src/`), wallet-only sign-in with two confirmations, Elysium network switch
- Owner tools: `/deploy.html` (compile, deploy and manage from your wallet, works in a phone wallet browser)

## Live contract

Elysium mainnet: [`0xb67986425ac6e77f5df3dbe8b1155aef4097b7be`](https://elysium.kinetiq.xyz/address/0xb67986425ac6e77f5df3dbe8b1155aef4097b7be)
(owner `0x97BDcCB07d4682346E319DBC48d60a1F825756e3`). Set as `VITE_NFT_CONTRACT` in Vercel.

## What the contract does

| Function | Who | Effect |
| --- | --- | --- |
| `mint(quantity)` | anyone | mints in the active phase: checks the list (free/whitelist), phase cap, per-wallet cap and exact price |
| `setPhase(0–3)` | owner | by hand: 0 closed (start), 1 free mint, 2 whitelist, 3 public — one phase at a time; stops the timer |
| `setAllowlist(phase, addresses, bool)` | owner | add / remove wallets on the free mint (1) or whitelist (2) list |
| `startSchedule(start)` | owner | timed mint from `start` (unix seconds, 0 = now): Free mint 30 min → Whitelist 30 min → Public 1 h → closed |
| `setPhaseDurations(free, wl, public)` | owner | change the timed mint's phase lengths in seconds (0 skips a phase) |
| `setPhaseConfig(phase, price, maxPerWallet, cap, listOnly)` | owner | change a phase's settings(on `/deploy.html` → step 4 → **Phase settings** / **Make Whitelist free**) |
| `ownerMint(to, quantity)` | owner | free mint for team or giveaways, capped by max supply only |
| `setHiddenURI` / `setBaseURI` / `lockMetadata` | owner | hidden metadata, reveal, freeze forever |
| `withdraw(to)` | owner | send the mint proceeds (HYPE) to an address |
| `mintInfo(user)` | view | phase, minted, price, limits and the user's eligibility in one call |

Per-wallet limits count per phase. Unminted free/whitelist ducks roll over to public. Token ids run 1…111;
the owner can **never** raise the supply. Not independently audited.

## 1. Deploy (from your phone)

1. Open `https://<your-domain>/deploy.html` **inside your wallet app's browser** (MetaMask, Rabby, OKX…), on Elysium with a little HYPE for gas.
2. **Connect** → **Compile** → check the values (The Ugly Duck, TUD, 111 and the three phase rows) → **Deploy contract**. Copy the address.
3. Vercel → Project → **Settings → Environment Variables**: `VITE_NFT_CONTRACT` = that address → **Redeploy**.
4. Back on `/deploy.html` → step 4: paste wallets → **Add to Free mint list** / **Add to Whitelist**, then **Start Free mint**,
   later **Start Whitelist**, then **Start Public**.

Optional: verify the contract on the Elysium explorer (Blockscout) → **Verify & Publish** → *Solidity (Standard JSON input)*,
compiler `v0.8.24+commit.e11b9ed9`, upload the file from **Download verification JSON**, paste the constructor
arguments shown after deploy.

## Whitelist entries (Google Form)

The Whitelist section's tasks (follow, like, retweet on X) collect a wallet and send it to a Google Form
(**TUD Whitelist**), set in `src/config/site.ts` → `whitelist.form`. Answers land in the form's **Responses** tab;
tap **Link to Sheets** there for a spreadsheet.

To use another form: give it three short-answer questions (Wallet, Link reply X, Tasks), publish it for
"anyone with the link", then **⋮ → Pre-fill form**, fill each field, **Get link**, and copy the `entry.NNN` ids and the
form id into `whitelist.form`.

Google doesn't tell the site whether a response was saved, and the form doesn't block repeats: remove duplicate
wallets in the Sheet (**Data → Data cleanup → Remove duplicates**), check the X accounts by hand, then draw 50 at
random (a `=RAND()` column, sort, take the first 50) and add them on `/deploy.html` → **Add to Whitelist**.

## 2. Artwork and reveal

Before reveal every duck shows `public/metadata/hidden.json` (a "Revealing soon" card).

`public/metadata/1.json … 121.json` are ready: #1–111 use the 111 collection images (`public/images/`, in the
gallery order of `src/config/site.ts`), #112–121 (owner reserve) use `public/images/reserve/112–121.png`.
Image links point to `https://tudnftclub.com`; regenerate them if the site moves to another domain.

To reveal: `/deploy.html` → step 4 → **Reveal** with `https://tudnftclub.com/metadata/` → check on the
explorer / OpenSea (Refresh metadata) → **Lock metadata** when everything looks right.

## 3. Logo

The logo is `src/assets/logo.jpg` (navbar, cards); the tab icons are `public/favicon.png` and `public/apple-touch-icon.png`.

## Pages

`/` (home: intro, collection, FAQ), `/mint`, `/whitelist` (tasks + entry), `/checker` (whitelist checker), `/terms`,
`/privacy`. `vercel.json` rewrites every path without a file extension to `index.html`, so these open directly;
files such as `/deploy.html` are still served as they are. Old `#mint`-style links redirect to the path.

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
