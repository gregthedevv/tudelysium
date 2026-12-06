import { AnimatePresence, motion } from "framer-motion";
import { AppProvider, useApp } from "./lib/app-state";
import { Navbar } from "./components/layout/Navbar";
import { Footer } from "./components/layout/Footer";
import { WalletModal } from "./components/layout/WalletModal";
import { CheckerPage, HomePage, MintPage, WhitelistPage } from "./pages/Mint";
import { PrivacyPage, TermsPage } from "./pages/Legal";

function Routes() {
  const { page } = useApp();
  const Page = { home: HomePage, mint: MintPage, whitelist: WhitelistPage, checker: CheckerPage, terms: TermsPage, privacy: PrivacyPage, signup: HomePage, signin: HomePage }[page];
  return (
    <>
      <Navbar />
      <AnimatePresence mode="wait">
        <motion.main
          key={page}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        >
          <Page />
        </motion.main>
      </AnimatePresence>
      <Footer />
      <WalletModal />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Routes />
    </AppProvider>
  );
}
