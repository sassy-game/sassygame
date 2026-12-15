import { useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  Heart,
  LogOut,
  Smartphone,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  JOURNAL_ARTICLES,
  PACKS,
  type Language,
  type PackMeta,
} from "@/data/sassyData";
import { SassyLogo, useMotionPreference } from "./BrandMark";
import { DeckStack } from "./CardBacks";

/* ------------------------------------------------------------------ */
/* 8. STORE + CHECKOUT SHEET WITH DEMO10 (€6.90 - €0.69 = €6.21)       */
/* ------------------------------------------------------------------ */
export function StoreScreen({
  ownedIds,
  onBuy,
  onNavigate,
}: {
  ownedIds: string[];
  onBuy: (pack: PackMeta) => void;
  onNavigate: (hash: string) => void;
}) {
  const paidPacks = PACKS.filter((p) => p.priceEur > 0);

  return (
    <div className="space-y-6 px-4 pt-5 pb-28">
      <header className="flex items-center justify-between">
        <h1 className="font-display text-[42px] tracking-[-0.04em] text-foreground">Store</h1>
        <span className="rounded-full border border-rose/40 bg-secondary/70 px-3 py-1 text-xs font-medium text-rose">
          Code: DEMO10
        </span>
      </header>

      <p className="text-sm text-muted-foreground">
        Every pack is a physical deck you keep forever. Try <strong className="text-foreground">DEMO10</strong> at
        checkout for 10% off.
      </p>

      <div className="space-y-4">
        {paidPacks.map((pack) => {
          const owned = ownedIds.includes(pack.id);
          return (
            <div
              key={pack.id}
              className="sassy-plaque flex items-center gap-4 rounded-2xl border border-border/80 p-4"
            >
              <div className="shrink-0">
                <DeckStack kind={pack.kind} size="sm" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-display text-xs tracking-[0.16em] uppercase text-rose">
                  {pack.world}
                </p>
                <p className="font-display text-base font-medium text-foreground">{pack.title}</p>
                <p className="text-xs text-muted-foreground">{pack.tagline}</p>
                <div className="flex items-center gap-2 pt-2">
                  {owned ? (
                    <button
                      type="button"
                      onClick={() => onNavigate(pack.playRoute)}
                      className="min-h-[44px] rounded-xl border border-border bg-secondary px-4 text-xs font-medium text-foreground"
                    >
                      Play deck
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onBuy(pack)}
                      className="sassy-primary-button min-h-[44px] px-4 text-xs"
                    >
                      Buy for {pack.priceLabel}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CheckoutSheet({
  pack,
  onClose,
  onComplete,
}: {
  pack: PackMeta | null;
  onClose: () => void;
  onComplete: (packId: string) => void;
}) {
  const [codeInput, setCodeInput] = useState("DEMO10");
  const [appliedCode, setAppliedCode] = useState("DEMO10");
  const [done, setDone] = useState(false);

  if (!pack) return null;

  const hasDiscount = appliedCode.trim().toUpperCase() === "DEMO10";
  const subtotal = pack.priceEur;
  const discount = hasDiscount ? Number((subtotal * 0.1).toFixed(2)) : 0;
  const total = Number((subtotal - discount).toFixed(2));

  const applyPromo = () => {
    setAppliedCode(codeInput.trim().toUpperCase());
  };

  const finishCheckout = () => {
    setDone(true);
    onComplete(pack.id);
    window.setTimeout(() => {
      setDone(false);
      onClose();
    }, 900);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Checkout"
      className="fixed inset-0 z-50 flex items-end justify-center bg-obsidian/85 backdrop-blur-sm"
    >
      <div className="w-full max-w-[390px] rounded-t-[28px] border-t border-border bg-background px-5 pt-5 pb-8">
        <div className="flex items-center justify-between pb-4">
          <h2 className="font-display text-lg font-medium text-foreground">Checkout</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-secondary/75 text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {done ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/25 text-primary">
              <Check className="h-6 w-6" />
            </span>
            <p className="font-display text-xl text-foreground">{pack.title} unlocked</p>
            <p className="text-xs text-muted-foreground">Added to My games in this prototype.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-2xl border border-border/75 bg-secondary/45 p-3.5">
              <div>
                <p className="font-display text-base font-medium text-foreground">{pack.title}</p>
                <p className="text-xs text-muted-foreground">{pack.cardCount} cards · One-time</p>
              </div>
              <span className="text-sm font-medium tabular-nums text-foreground">
                €{subtotal.toFixed(2)}
              </span>
            </div>

            {/* Promo code input */}
            <div className="space-y-2">
              <label htmlFor="promo-code" className="text-xs font-medium text-muted-foreground">
                Discount code
              </label>
              <div className="flex gap-2">
                <input
                  id="promo-code"
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="Enter code (DEMO10)"
                  className="min-h-[46px] flex-1 rounded-xl border border-input bg-secondary/60 px-3.5 text-sm uppercase text-foreground"
                />
                <button
                  type="button"
                  onClick={applyPromo}
                  className="min-h-[46px] rounded-xl border border-border bg-secondary px-4 text-xs font-medium text-foreground"
                >
                  Apply
                </button>
              </div>
              {hasDiscount && (
                <p className="flex items-center gap-1.5 text-xs text-rose">
                  <Tag className="h-3.5 w-3.5" />
                  DEMO10 applied (10% off)
                </p>
              )}
            </div>

            {/* Breakdown */}
            <div className="space-y-1.5 border-t border-border/70 pt-3 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Pack price</span>
                <span className="tabular-nums">€{subtotal.toFixed(2)}</span>
              </div>
              {hasDiscount && (
                <div className="flex justify-between text-rose">
                  <span>Discount (DEMO10)</span>
                  <span className="tabular-nums">−€{discount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1.5 text-base font-medium text-foreground">
                <span>Total</span>
                <span className="tabular-nums">€{total.toFixed(2)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={finishCheckout}
              className="sassy-primary-button w-full px-5 text-base"
            >
              Pay €{total.toFixed(2)} (Demo)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 9. MY GAMES (Owned, Favourites, Recent)                             */
/* ------------------------------------------------------------------ */
export function MyGamesScreen({
  ownedIds,
  favouriteIds,
  onToggleFavourite,
  onNavigate,
}: {
  ownedIds: string[];
  favouriteIds: string[];
  onToggleFavourite: (id: string) => void;
  onNavigate: (hash: string) => void;
}) {
  const [tab, setTab] = useState<"owned" | "favourites" | "recent">("owned");

  const list = PACKS.filter((p) => {
    if (tab === "owned") return ownedIds.includes(p.id);
    if (tab === "favourites") return favouriteIds.includes(p.id);
    return p.recent;
  });

  return (
    <div className="space-y-5 px-4 pt-5 pb-28">
      <h1 className="font-display text-[42px] tracking-[-0.04em] text-foreground">My games</h1>

      <div role="tablist" className="grid grid-cols-3 gap-1.5 rounded-2xl border border-border bg-secondary/60 p-1">
        {(
          [
            { id: "owned", label: "Owned" },
            { id: "favourites", label: "Favourites" },
            { id: "recent", label: "Recent" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`min-h-[44px] rounded-xl text-xs font-medium transition-colors ${
              tab === item.id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="rounded-2xl border border-border/70 bg-secondary/40 p-6 text-center text-sm text-muted-foreground">
          No decks here yet.
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((pack) => {
            const isFav = favouriteIds.includes(pack.id);
            return (
              <div
                key={pack.id}
                className="sassy-plaque flex items-center justify-between gap-3 rounded-2xl border border-border/80 p-3.5"
              >
                <button
                  type="button"
                  onClick={() => onNavigate(pack.playRoute)}
                  className="flex flex-1 items-center gap-3.5 text-left"
                >
                  <div className="shrink-0">
                    <DeckStack kind={pack.kind} size="sm" />
                  </div>
                  <div>
                    <p className="font-display text-xs tracking-[0.16em] uppercase text-rose">
                      {pack.world}
                    </p>
                    <p className="text-sm font-medium text-foreground">{pack.title}</p>
                    <p className="text-xs text-muted-foreground">{pack.cardCount} cards</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFavourite(pack.id)}
                  aria-label={isFav ? "Remove favourite" : "Save favourite"}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-secondary/60"
                >
                  <Heart className={`h-4 w-4 ${isFav ? "fill-primary text-primary" : "text-muted-foreground"}`} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 10. ACCOUNT (email, language, purchases, terms, sign out, delete)   */
/* ------------------------------------------------------------------ */
export function AccountScreen({
  email,
  language,
  ownedIds,
  onSelectLanguage,
  onSignOut,
  onNavigate,
}: {
  email: string;
  language: Language;
  ownedIds: string[];
  onSelectLanguage: (lang: Language) => void;
  onSignOut: () => void;
  onNavigate: (hash: string) => void;
}) {
  const { animationsEnabled, toggleAnimations } = useMotionPreference();
  const [showTerms, setShowTerms] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const purchasedPacks = PACKS.filter((p) => ownedIds.includes(p.id));

  return (
    <div className="space-y-6 px-4 pt-5 pb-28">
      <h1 className="font-display text-[42px] tracking-[-0.04em] text-foreground">Account</h1>

      {/* E-mail */}
      <section className="rounded-2xl border border-border/80 bg-secondary/45 p-4">
        <p className="text-xs tracking-[0.14em] uppercase text-muted-foreground">E-mail</p>
        <p className="mt-1 text-base font-medium text-foreground">{email}</p>
      </section>

      {/* Language */}
      <section className="space-y-2.5">
        <p className="text-xs font-medium tracking-[0.16em] uppercase text-muted-foreground">
          Language
        </p>
        <div className="grid grid-cols-3 gap-2">
          {(["ET", "EN", "RU"] as Language[]).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => onSelectLanguage(lang)}
              className={`min-h-[46px] rounded-xl border text-sm font-medium transition-colors ${
                language === lang
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-secondary/60 text-foreground"
              }`}
            >
              {lang}
            </button>
          ))}
        </div>
      </section>

      {/* Purchases */}
      <section className="space-y-2.5">
        <p className="text-xs font-medium tracking-[0.16em] uppercase text-muted-foreground">
          Purchases ({purchasedPacks.length})
        </p>
        <div className="space-y-2 rounded-2xl border border-border/75 bg-secondary/35 p-3.5">
          {purchasedPacks.map((p) => (
            <div key={p.id} className="flex items-center justify-between text-sm">
              <span className="text-foreground">{p.title}</span>
              <span className="text-xs text-rose">{p.priceLabel === "Free" ? "Free" : "Owned"}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Links & toggles */}
      <section className="space-y-2">
        <button
          type="button"
          onClick={() => onNavigate("#/install")}
          className="flex min-h-[52px] w-full items-center justify-between rounded-xl border border-border/75 bg-secondary/45 px-4 text-sm font-medium text-foreground"
        >
          <span className="flex items-center gap-2.5">
            <Smartphone className="h-4 w-4 text-rose" />
            Add to home screen
          </span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </button>

        <button
          type="button"
          onClick={toggleAnimations}
          className="flex min-h-[52px] w-full items-center justify-between rounded-xl border border-border/75 bg-secondary/45 px-4 text-sm font-medium text-foreground"
        >
          <span>Card animations</span>
          <span className="text-xs text-rose">{animationsEnabled ? "On" : "Paused"}</span>
        </button>

        <button
          type="button"
          onClick={() => setShowTerms((t) => !t)}
          className="flex min-h-[52px] w-full items-center justify-between rounded-xl border border-border/75 bg-secondary/45 px-4 text-sm font-medium text-foreground"
        >
          <span>Terms of use & privacy</span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </button>

        {showTerms && (
          <div className="rounded-xl border border-border bg-secondary/30 p-3.5 text-xs leading-relaxed text-muted-foreground">
            SASSYGAME is an 18+ private prototype. No analytics, no tracking, and no data leaves
            this browser.
          </div>
        )}
      </section>

      {/* Sign out & Delete account */}
      <section className="space-y-2.5 border-t border-border/60 pt-4">
        <button
          type="button"
          onClick={onSignOut}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-border bg-secondary/80 px-4 text-sm font-medium text-foreground"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>

        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-destructive/45 bg-transparent px-4 text-sm font-medium text-rose"
          >
            <Trash2 className="h-4 w-4" />
            Delete account
          </button>
        ) : (
          <div className="space-y-2.5 rounded-2xl border border-destructive/60 bg-secondary/60 p-4">
            <p className="text-xs leading-relaxed text-foreground">
              Delete this prototype account and return to Sign in?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[44px] rounded-xl border border-border bg-secondary text-xs font-medium text-foreground"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(false);
                  onSignOut();
                }}
                className="min-h-[44px] rounded-xl bg-destructive text-xs font-medium text-destructive-foreground"
              >
                Confirm delete
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 11. SIGN IN (email -> 6-digit code + 18+ terms checkbox)            */
/* ------------------------------------------------------------------ */
export function SignInScreen({
  onSignedIn,
  onNavigate,
}: {
  onSignedIn: (email: string) => void;
  onNavigate: (hash: string) => void;
}) {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("maya@example.com");
  const [code, setCode] = useState("482910");
  const [accepted, setAccepted] = useState(true);
  const [error, setError] = useState("");

  const handleSendCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes("@")) {
      setError("Please enter a valid e-mail address.");
      return;
    }
    setError("");
    setStep("code");
  };

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().length !== 6) {
      setError("Enter the 6-digit code.");
      return;
    }
    if (!accepted) {
      setError("Please confirm you are 18+ and accept the terms.");
      return;
    }
    setError("");
    onSignedIn(email.trim());
  };

  return (
    <div className="flex min-h-full flex-col justify-between px-5 pt-6 pb-10">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => (step === "code" ? setStep("email") : onNavigate("#/"))}
          aria-label="Back"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-secondary/75 text-foreground"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <SassyLogo size="sm" />
        <div className="w-11" />
      </header>

      <div className="my-auto py-8">
        {step === "email" ? (
          <form onSubmit={handleSendCode} className="space-y-5">
            <div className="space-y-1.5">
              <h1 className="font-display text-3xl font-light text-foreground">Sign in</h1>
              <p className="text-sm text-muted-foreground">
                We will send a 6-digit code to your e-mail. No password needed.
              </p>
            </div>

            <div className="space-y-2">
              <label htmlFor="signin-email" className="text-xs font-medium text-muted-foreground">
                E-mail address
              </label>
              <input
                id="signin-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-[50px] w-full rounded-xl border border-input bg-secondary/60 px-4 text-base text-foreground"
              />
            </div>

            {error && <p className="text-xs text-rose">{error}</p>}

            <button
              type="submit"
              className="sassy-primary-button w-full px-5 text-base"
            >
              Send 6-digit code
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="space-y-5">
            <div className="space-y-1.5">
              <h1 className="font-display text-3xl font-light text-foreground">Enter code</h1>
              <p className="text-sm text-muted-foreground">
                Prototype code sent to <strong className="text-foreground">{email}</strong>.
              </p>
            </div>

            <div className="space-y-2">
              <label htmlFor="signin-code" className="text-xs font-medium text-muted-foreground">
                6-digit code
              </label>
              <input
                id="signin-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                className="min-h-[54px] w-full rounded-xl border border-input bg-secondary/60 px-4 text-center font-display text-2xl tracking-[0.35em] text-foreground"
              />
            </div>

            <label className="flex min-h-[48px] cursor-pointer items-start gap-3 rounded-xl border border-border/75 bg-secondary/40 p-3.5 text-xs leading-relaxed text-foreground">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
              />
              <span>I am at least 18 years old and accept the terms of use.</span>
            </label>

            {error && <p className="text-xs text-rose">{error}</p>}

            <button
              type="submit"
              className="sassy-primary-button w-full px-5 text-base"
            >
              Continue
            </button>
          </form>
        )}
      </div>
      <div />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 12. ADD TO HOME SCREEN GUIDE (iPhone & Android)                     */
/* ------------------------------------------------------------------ */
export function InstallGuideScreen({ onNavigate }: { onNavigate: (hash: string) => void }) {
  const [platform, setPlatform] = useState<"iphone" | "android">("iphone");

  const steps =
    platform === "iphone"
      ? [
          "Open SASSYGAME in Safari on your iPhone.",
          "Tap the Share button at the bottom of the screen.",
          "Scroll down and tap 'Add to Home Screen'.",
          "Tap 'Add' in the top right — the red S icon appears on your home screen.",
        ]
      : [
          "Open SASSYGAME in Chrome on your Android phone.",
          "Tap the three-dot menu in the top right corner.",
          "Tap 'Add to Home screen' or 'Install app'.",
          "Confirm 'Add' to launch SASSYGAME full-screen like an app.",
        ];

  return (
    <div className="space-y-6 px-4 pt-4 pb-12">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate("#/account")}
          aria-label="Back to Account"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-secondary/75 text-foreground"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <span className="font-display text-xs tracking-[0.2em] uppercase text-muted-foreground">
          Install guide
        </span>
        <div className="w-11" />
      </header>

      <div className="space-y-1.5">
        <h1 className="font-display text-3xl font-light text-foreground">Add to home screen</h1>
        <p className="text-sm text-muted-foreground">
          Play full-screen without browser bars — nothing to download from an app store.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-border bg-secondary/60 p-1">
        <button
          type="button"
          onClick={() => setPlatform("iphone")}
          className={`min-h-[46px] rounded-xl text-sm font-medium ${
            platform === "iphone"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          iPhone
        </button>
        <button
          type="button"
          onClick={() => setPlatform("android")}
          className={`min-h-[46px] rounded-xl text-sm font-medium ${
            platform === "android"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Android
        </button>
      </div>

      <ol className="space-y-3">
        {steps.map((step, i) => (
          <li
            key={step}
            className="flex items-start gap-3.5 rounded-2xl border border-border/75 bg-secondary/45 p-4"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-primary/60 font-display text-xs font-medium text-rose">
              {i + 1}
            </span>
            <p className="text-sm leading-relaxed text-foreground">{step}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 13. THE SASSY JOURNAL (List + Article)                              */
/* ------------------------------------------------------------------ */
export function JournalListScreen({ onNavigate }: { onNavigate: (hash: string) => void }) {
  return (
    <div className="space-y-6 px-4 pt-4 pb-14">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate("#/")}
          aria-label="Back to Home"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-secondary/75 text-foreground"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <span className="font-display text-xs tracking-[0.2em] uppercase text-rose">
          THE SASSY JOURNAL
        </span>
        <div className="w-11" />
      </header>

      <div className="space-y-1">
        <h1 className="font-display text-3xl font-light text-foreground">THE SASSY JOURNAL</h1>
        <p className="text-sm text-muted-foreground">
          Short reads on curiosity, pacing, and making an evening feel intentional.
        </p>
      </div>

      <div className="space-y-3.5">
        {JOURNAL_ARTICLES.map((article) => (
          <button
            key={article.slug}
            type="button"
            onClick={() => onNavigate(`#/journal/${article.slug}`)}
            className="sassy-plaque flex w-full items-start gap-3.5 rounded-2xl border border-border/80 p-4 text-left transition-colors hover:border-rose/60"
          >
            <BookOpen className="mt-1 h-5 w-5 shrink-0 text-rose" />
            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-medium text-foreground">{article.title}</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">{article.excerpt}</p>
              <p className="text-xs font-medium text-rose">{article.readTime}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

export function JournalArticleScreen({
  slug,
  onNavigate,
}: {
  slug: string;
  onNavigate: (hash: string) => void;
}) {
  const article = JOURNAL_ARTICLES.find((a) => a.slug === slug) ?? JOURNAL_ARTICLES[0]!;

  return (
    <article className="space-y-6 px-5 pt-4 pb-16">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate("#/journal")}
          aria-label="Back to Journal"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-secondary/75 text-foreground"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <span className="font-display text-xs tracking-[0.2em] uppercase text-rose">
          THE SASSY JOURNAL
        </span>
        <div className="w-11" />
      </header>

      <div className="space-y-2 border-b border-border/60 pb-5">
        <p className="text-xs font-medium text-rose">{article.readTime}</p>
        <h1 className="font-display text-3xl leading-tight font-normal text-foreground">
          {article.title}
        </h1>
      </div>

      <div className="space-y-4 text-base leading-relaxed text-foreground/90">
        {article.body.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>

      <div className="pt-4">
        <button
          type="button"
          onClick={() => onNavigate("#/play/questions")}
          className="sassy-primary-button w-full px-5 text-base"
        >
          Play First Spark
        </button>
      </div>
    </article>
  );
}