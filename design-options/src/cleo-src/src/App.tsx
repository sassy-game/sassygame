// Option D (Cleo): the one page that holds every screen, switched by the hash route.
import { useEffect, useState } from "react";
import { PACKS, type Language, type PackMeta } from "@/data/sassyData";
import { MotionPreferenceProvider, ReducedMotionBanner } from "@/components/sassy/BrandMark";
import { CardGalleryScreen } from "@/components/sassy/CardGalleryScreen";
import { GameRoomScreen } from "@/components/sassy/GameRoomScreen";
import {
  AgeGateScreen,
  BottomTabBar,
  GamesWorldScreen,
  HomeScreen,
  PackDetailScreen,
} from "@/components/sassy/HomeAndWorldScreens";
import {
  ChallengePlayer,
  GuessPlayer,
  QuestionsPlayer,
  SurpriseDrawPlayer,
  ThisOrThatPlayer,
} from "@/components/sassy/Players";
import {
  AccountScreen,
  CheckoutSheet,
  InstallGuideScreen,
  JournalArticleScreen,
  JournalListScreen,
  MyGamesScreen,
  SignInScreen,
  StoreScreen,
} from "@/components/sassy/StoreAndAccountScreens";

interface ParsedHash {
  path: string;
  params: URLSearchParams;
}

function parseHash(raw: string): ParsedHash {
  const cleaned = raw.replace(/^#/, "") || "/age";
  const [pathPart, queryPart] = cleaned.split("?");
  const normalized = pathPart && pathPart.startsWith("/") ? pathPart : `/${pathPart ?? ""}`;
  return {
    path: normalized,
    params: new URLSearchParams(queryPart ?? ""),
  };
}

export default function SassyGamePrototype() {
  const [hash, setHash] = useState<string>("#/age");
  const [language, setLanguage] = useState<Language>("EN");
  const [email, setEmail] = useState<string>("maya@example.com");
  const [ownedIds, setOwnedIds] = useState<string[]>(() =>
    PACKS.filter((p) => p.owned).map((p) => p.id),
  );
  const [favouriteIds, setFavouriteIds] = useState<string[]>(() =>
    PACKS.filter((p) => p.favourite).map((p) => p.id),
  );
  const [checkoutPack, setCheckoutPack] = useState<PackMeta | null>(null);

  useEffect(() => {
    const syncFromWindow = () => {
      const current = window.location.hash;
      if (!current) {
        const confirmed = window.localStorage.getItem("sassygame_age_ok") === "true";
        const initial = confirmed ? "#/" : "#/age";
        window.location.hash = initial;
        setHash(initial);
      } else {
        setHash(current);
      }
      setCheckoutPack(null);
    };
    syncFromWindow();
    window.addEventListener("hashchange", syncFromWindow);
    return () => window.removeEventListener("hashchange", syncFromWindow);
  }, []);

  const navigate = (nextHash: string) => {
    window.location.hash = nextHash;
    setHash(nextHash);
    window.scrollTo({ top: 0 });
  };

  const toggleFavourite = (id: string) => {
    setFavouriteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleUnlockPack = (packId: string) => {
    setOwnedIds((prev) => (prev.includes(packId) ? prev : [...prev, packId]));
  };

  const { path, params } = parseHash(hash);
  const showTabBar = ["/", "/store", "/my-games", "/account", "/world/games"].includes(path);

  const renderScreen = () => {
    if (path === "/age") {
      return (
        <AgeGateScreen
          language={language}
          onSelectLanguage={setLanguage}
          onConfirm={() => {
            window.localStorage.setItem("sassygame_age_ok", "true");
            navigate("#/");
          }}
        />
      );
    }
    if (path === "/cards") {
      return <CardGalleryScreen onNavigate={navigate} />;
    }
    if (path === "/world/games") {
      return <GamesWorldScreen ownedIds={ownedIds} onNavigate={navigate} />;
    }
    if (path === "/pack/after-dark") {
      return (
        <PackDetailScreen
          owned={ownedIds.includes("after-dark")}
          favourite={favouriteIds.includes("after-dark")}
          onToggleFavourite={() => toggleFavourite("after-dark")}
          onBuy={(pack) => setCheckoutPack(pack)}
          onNavigate={navigate}
        />
      );
    }
    if (path === "/play/questions") {
      const startCard = Number(params.get("card") ?? "1") || 1;
      const preview = params.get("preview") ? Number(params.get("preview")) : undefined;
      const afterDarkPack = PACKS.find((p) => p.id === "after-dark")!;
      return (
        <QuestionsPlayer
          startCard={startCard}
          previewLimit={preview}
          language={language}
          onNavigate={navigate}
          onBuyAfterDark={() => setCheckoutPack(afterDarkPack)}
        />
      );
    }
    if (path === "/play/this-or-that") {
      return <ThisOrThatPlayer onNavigate={navigate} />;
    }
    if (path === "/play/guess") {
      return <GuessPlayer onNavigate={navigate} />;
    }
    if (path === "/play/challenge") {
      return <ChallengePlayer onNavigate={navigate} />;
    }
    if (path === "/play/surprise") {
      return <SurpriseDrawPlayer onNavigate={navigate} />;
    }
    if (path === "/gameroom/strangers-at-the-bar") {
      const step = params.get("step") ? Number(params.get("step")) : undefined;
      return <GameRoomScreen initialStep={step} onNavigate={navigate} />;
    }
    if (path === "/store") {
      return (
        <StoreScreen
          ownedIds={ownedIds}
          onBuy={(pack) => setCheckoutPack(pack)}
          onNavigate={navigate}
        />
      );
    }
    if (path === "/my-games") {
      return (
        <MyGamesScreen
          ownedIds={ownedIds}
          favouriteIds={favouriteIds}
          onToggleFavourite={toggleFavourite}
          onNavigate={navigate}
        />
      );
    }
    if (path === "/account") {
      return (
        <AccountScreen
          email={email}
          language={language}
          ownedIds={ownedIds}
          onSelectLanguage={setLanguage}
          onSignOut={() => navigate("#/sign-in")}
          onNavigate={navigate}
        />
      );
    }
    if (path === "/sign-in") {
      return (
        <SignInScreen
          onSignedIn={(nextEmail) => {
            setEmail(nextEmail);
            navigate("#/");
          }}
          onNavigate={navigate}
        />
      );
    }
    if (path === "/install") {
      return <InstallGuideScreen onNavigate={navigate} />;
    }
    if (path === "/journal") {
      return <JournalListScreen onNavigate={navigate} />;
    }
    if (path.startsWith("/journal/")) {
      const slug = path.replace("/journal/", "");
      return <JournalArticleScreen slug={slug} onNavigate={navigate} />;
    }
    return <HomeScreen language={language} onNavigate={navigate} />;
  };

  return (
    <MotionPreferenceProvider>
      <div className="relative min-h-screen w-full overflow-hidden bg-background sm:flex sm:justify-center sm:py-6">
        <div aria-hidden="true" className="pointer-events-none fixed left-1/2 top-0 h-[700px] w-[900px] -translate-x-1/2 rounded-full bg-primary/10 blur-[140px]" />
        <aside className="pointer-events-none fixed left-10 top-10 hidden xl:block">
          <p className="sassy-kicker text-rose">SASSYGAME / 18+</p>
          <p className="mt-4 max-w-[220px] font-display text-3xl leading-snug text-foreground/70">A private card game for two.</p>
        </aside>
        <aside className="pointer-events-none fixed right-10 bottom-10 hidden text-right xl:block">
          <p className="sassy-kicker text-muted-foreground">ONE PHONE · TWO PEOPLE</p>
          <p className="mt-3 text-xs tracking-[0.14em] text-muted-foreground">LACQUER & LIGHT / CONCEPT 01</p>
        </aside>
        <main className="sassy-phone-frame relative flex min-h-screen w-full max-w-[390px] flex-col overflow-x-hidden text-foreground sm:min-h-[844px] sm:rounded-[42px] sm:border sm:border-border/70 sm:shadow-2xl">
          <ReducedMotionBanner />
          <div className="flex-1">{renderScreen()}</div>
          {showTabBar && (
            <BottomTabBar currentPath={path} language={language} onNavigate={navigate} />
          )}
          <CheckoutSheet
            pack={checkoutPack}
            onClose={() => setCheckoutPack(null)}
            onComplete={handleUnlockPack}
          />
        </main>
      </div>
    </MotionPreferenceProvider>
  );
}
