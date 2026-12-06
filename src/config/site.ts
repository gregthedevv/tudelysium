/**
 * All copy and settings for The Ughly Duck mint site live here.
 * On-chain values (price, supply, wallet cap) are read from the contract; the numbers below are
 * what the site shows before the contract address is set.
 */

export type PageId = "home" | "mint" | "whitelist" | "checker" | "terms" | "privacy" | "signup" | "signin";

export const site = {
  brand: {
    name: "The Ughly Duck",
    short: "Ughly Duck",
    locale: "en-US",
    currency: "USD",
  },

  nav: {
    signIn: "Connect wallet",
    signOut: "Disconnect",
  },

  app: {
    connect: "Connect",
    links: [
      { label: "Mint", target: "mint" },
      { label: "Whitelist", target: "whitelist" },
      { label: "WL Checker", target: "checker" },
      { label: "Collection", target: "collection" },
      { label: "FAQ", target: "faq" },
    ],
  },

  /** Shown until the contract address is set (VITE_NFT_CONTRACT). Keep in sync with the deploy settings. */
  collection: {
    symbol: "TUD",
    supply: 111,
    network: "Elysium",
    standard: "ERC-721",
    phases: [
      { id: 1, name: "Free mint", who: "Free mint list", price: "0", maxPerWallet: 1, cap: 10 },
      { id: 2, name: "Whitelist", who: "Whitelist", price: "0.1", maxPerWallet: 2, cap: 50 },
      { id: 3, name: "Public", who: "Everyone", price: "0.25", maxPerWallet: 2, cap: 0 },
    ],
  },

  hero: {
    kicker: "111 ducks on Elysium",
    title: "The Ughly Duck",
    cta: "Whitelist",
    lede: "111 hand-made ducks that never made it into the pretty pond. Minted on Elysium, the fast Layer 2 next to Hyperliquid.",
  },

  mint: {
    soon: "Mint opens soon",
    soonNote: "The contract isn't live yet. Follow along so you don't miss the start.",
    closed: "Mint is closed right now",
    notListed: "Not on the list for this phase",
    soldOut: "Sold out",
    cta: (n: number) => `Mint ${n} TUD`,
    connect: "Connect wallet to mint",
    switch: "Switch to Elysium",
    gasNote: "You pay the mint price plus a small HYPE gas fee on Elysium.",
  },

  whitelist: {
    title: "Whitelist",
    note: "Finish the tasks and send your entry. The team checks entries by hand and adds picked wallets before the whitelist phase.",
    /**
     * Google Form that stores entries (responses tab / linked Sheet). Field ids come from the form's
     * pre-filled link (⋮ → Formulir pra-pengisian → Dapatkan link): entry.NNN=…
     */
    form: {
      action: "https://docs.google.com/forms/d/e/1FAIpQLSeB79c-oQ7wtW7T5Wodh7CKZF6mBenhMXcODQxPi4sr8gc-hw/formResponse",
      wallet: "entry.364676818",
      reply: "entry.473087195",
      tasks: "entry.789773617",
    },
    /** Set to true to switch on the wallet checker (it also needs VITE_NFT_CONTRACT). */
    checkerLive: false,
    soon: "Opens soon. Come back here to see if your wallet made the list.",
    /** Whitelist tasks. Put the real link in `url`; a task with no link shows "Soon". `required` adds a Required badge. */
    tasks: [
      { id: "follow", title: "Follow @tudnftclub on X", detail: "Turn on notifications so you catch the mint.", cta: "Follow", url: "https://x.com/tudnftclub", required: true },
      { id: "repost", title: "Like and repost the whitelist post", detail: "Open the post, like it and hit repost.", cta: "Repost", url: "https://x.com/tudnftclub/status/2129447675858956376", required: true },
      { id: "tag", title: "Tag 3 friends", detail: "Reply to the whitelist post tagging 3 friends, then paste the link to your reply.", cta: "Reply", url: "https://x.com/tudnftclub/status/2129447675858956376", input: "reply", required: true },
      { id: "telegram", title: "Join the Telegram", detail: "Say hi in the pond and get mint news first.", cta: "Join", url: "https://t.me/tudnftclub1" },
      { id: "wallet", title: "Drop your wallet", detail: "The Elysium (0x…) address you will mint with.", cta: "", url: "", input: "wallet" },
    ],
  },

  gallery: {
    title: "Meet the ducks",
    note: "Artwork reveals after mint. Until then every duck shows the same mystery card.",
    /** Add preview image paths (e.g. "/previews/1.png") when the art is ready. */
    previews: [
      "/images/1.png",
      "/images/2.png",
      "/images/3.png",
      "/images/4.png",
      "/images/5.png",
      "/images/6.png",
      "/images/8.png",
      "/images/9.png",
      "/images/10.png",
      "/images/13.png",
      "/images/14.png",
      "/images/15.png",
      "/images/16.png",
      "/images/17.png",
      "/images/18.png",
      "/images/19.png",
      "/images/20.png",
      "/images/23.png",
      "/images/24.png",
      "/images/25.png",
      "/images/26.png",
      "/images/27.jpg",
      "/images/30.png",
      "/images/32.png",
      "/images/33.png",
      "/images/34.png",
      "/images/35.png",
      "/images/36.png",
      "/images/39.jpg",
      "/images/40.jpg",
      "/images/41.jpg",
      "/images/42.jpg",
      "/images/43.jpg",
      "/images/44.png",
      "/images/45.png",
      "/images/46.png",
      "/images/47.png",
      "/images/48.png",
      "/images/51.png",
      "/images/52.png",
      "/images/53.jpg",
      "/images/53.png",
      "/images/54.png",
      "/images/55.jpg",
      "/images/58.png",
      "/images/59.jpg",
      "/images/60.png",
      "/images/61.jpg",
      "/images/62.png",
      "/images/63.jpg",
      "/images/64.jpg",
      "/images/66.jpg",
      "/images/67.jpg",
      "/images/69.jpg",
      "/images/70.jpg",
      "/images/71.png",
      "/images/72.jpg",
      "/images/73.jpg",
      "/images/74.jpg",
      "/images/75.jpg",
      "/images/76.jpg",
      "/images/77.jpg",
      "/images/78.jpg",
      "/images/79.jpg",
      "/images/80.jpg",
      "/images/81.jpg",
      "/images/82.png",
      "/images/83.jpg",
      "/images/85.jpg",
      "/images/86.jpg",
      "/images/87.jpg",
      "/images/88.jpg",
      "/images/89.png",
      "/images/90.jpg",
      "/images/91.jpg",
      "/images/92.png",
      "/images/93.jpg",
      "/images/94.jpg",
      "/images/95.jpg",
      "/images/96.jpg",
      "/images/97.jpg",
      "/images/98.jpg",
      "/images/99.png",
      "/images/100.jpeg",
      "/images/102.jpeg",
      "/images/103.jpeg",
      "/images/104.jpeg",
      "/images/105.jpeg",
      "/images/107.jpeg",
      "/images/108.jpeg",
      "/images/109.jpeg",
      "/images/110.jpeg",
      "/images/111.jpeg",
      "/images/112.jpeg",
      "/images/113.jpeg",
      "/images/114.jpeg",
      "/images/115.jpeg",
      "/images/116.jpeg",
      "/images/117.jpeg",
      "/images/118.jpeg",
      "/images/121.png",
      "/images/123.jpg",
      "/images/124.jpg",
      "/images/125.jpg",
      "/images/127.jpg",
      "/images/128.jpg",
      "/images/129.jpg",
      "/images/Screenshot_20260807_225401_Gallery.jpg",
      "/images/Screenshot_20260807_225437_Gallery.jpg",
      "/images/Screenshot_20260807_225443_Gallery.jpg",
      "/images/Screenshot_20260807_225449_Gallery.jpg"
    ],
  },

  faq: [
    { q: "How does the mint work?", a: "Three phases, one after another. Free mint: 10 ducks for the free mint list, 1 per wallet. Whitelist: 50 ducks at 0.1 HYPE, 2 per wallet. Public: the rest at 0.25 HYPE, 2 per wallet, open to everyone." },
    { q: "How do I get on the free mint or whitelist?", a: "Follow the collection's announcements. Lists are set by the team before each phase starts; the mint card tells you if your wallet is on the list." },
    { q: "Can I mint in more than one phase?", a: "Yes. Limits count per phase, so a wallet on both lists can mint in free mint, whitelist and public." },
    { q: "Which network is it on?", a: "Elysium (chain 99901), Kinetiq's Layer 2 next to Hyperliquid. Gas is paid in HYPE. When you connect, your wallet is offered a switch to Elysium." },
    { q: "When do I see my duck?", a: "Right after minting you own a numbered duck. The artwork is revealed after mint; until then it shows a mystery card." },
    { q: "Is this an investment?", a: "No. The Ughly Duck is a collectible. There's no promise of value, rewards or returns." },
  ],

  /** Terms and Privacy. Plain-language starting point; have a lawyer review before relying on it. */
  legal: {
    updated: "December 5, 2026",
    terms: {
      title: "Terms of use",
      intro: "These terms apply when you use this website to view or mint The Ughly Duck. By using it you agree to them.",
      sections: [
        { h: "What this is", p: "The Ughly Duck is a collection of 111 ERC-721 tokens on the Elysium network. This website lets you mint them from your own wallet. Minting happens on-chain through a smart contract; the website never holds your funds." },
        { h: "A collectible, not an investment", p: "A duck is a digital collectible. It carries no promise of value, profit, rewards, dividends or utility. Its price on any marketplace can go to zero." },
        { h: "Your wallet, your responsibility", p: "You connect your own self-custody wallet and approve every transaction yourself. Check each request before you sign it. We will never ask for your seed phrase or private key." },
        { h: "Smart contract risk", p: "The contract has been tested but not independently audited. Blockchains, wallets and networks can fail or be attacked, and transactions can't be reversed." },
        { h: "Artwork and metadata", p: "Owning a duck gives you the token and the right to display its artwork for personal use. Before reveal, every token shows the same placeholder. The creator may update metadata until it is locked on-chain." },
        { h: "Eligibility", p: "You are responsible for making sure minting and holding NFTs is legal where you live." },
        { h: "No warranty", p: "The site and contract are provided as is, without warranties of any kind. To the extent the law allows, the creators are not liable for losses from using them." },
        { h: "Changes", p: "These terms may change. The date at the top shows the latest version." },
      ],
    },
    privacy: {
      title: "Privacy policy",
      intro: "This site is built to collect as little as possible. There are no accounts, no email sign-up and no tracking cookies.",
      sections: [
        { h: "What we don't collect", p: "We don't ask for your name, email or ID, and we don't use analytics or advertising trackers." },
        { h: "Your wallet address", p: "When you connect a wallet, its public address is used in your browser to read how many ducks you've minted and to send your mint transaction. Your session isn't stored: it ends when you close or reload the page." },
        { h: "Services your browser talks to", p: "The site's code in your browser connects directly to the Elysium RPC (contract data and transactions), your wallet extension or app, and Google Fonts. Each sees your IP address under its own privacy policy." },
        { h: "Hosting", p: "The site is hosted on Vercel, which may keep standard server logs such as IP address, browser type and time of request." },
        { h: "Blockchain data is public", p: "Mints and transfers on Elysium are public by design. Anyone can look up a wallet address on a block explorer." },
      ],
    },
  },

  footer: {
    copyright: "© 2026 The Ughly Duck",
    disclaimer: "A digital collectible on Elysium. Not an investment. Smart contract not independently audited.",
    links: [
      { label: "Terms", page: "terms" as PageId },
      { label: "Privacy", page: "privacy" as PageId },
    ],
    x: "https://x.com/tudnftclub",
    telegram: "https://t.me/tudnftclub1",
  },
} as const;
