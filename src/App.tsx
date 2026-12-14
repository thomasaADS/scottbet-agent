import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { Nav, SiteFooter, WhatsappFab } from "@/components/site/chrome";
import { DemoGames } from "@/components/site/games";
import { firstTouch } from "@/attribution";
import { PAYOUT_PROOFS, TESTIMONIALS } from "@/content/social-proof";
import { ArticlePage } from "@/Page";
import { HOME_FAQ, findPage } from "@/seo/pages";
import "@/ref.css";
import "@/components/site/games.css";
import "@/components/site/pages.css";
import { site } from "@/site-config";
import { newEventId, trackPixel } from "@/track";

const SIGNUP = "#signup";
const SIGNED_KEY = "scottbet:signed-up";
const TRACKING = /^(utm_\w+|gclid|fbclid|ttclid)$/;

/** Destination site, carrying the visitor's campaign parameters along. */
function siteUrl(): string {
  try {
    const url = new URL(site.platformUrl);
    new URLSearchParams(firstTouch().search).forEach((value, key) => {
      if (TRACKING.test(key)) url.searchParams.set(key, value);
    });
    return url.toString();
  } catch {
    return site.platformUrl;
  }
}

const TOUR = [
  { src: "/images/site-home.webp", caption: "כל המשחקים החיים במסך אחד" },
  { src: "/images/site-live-match.webp", caption: "שידור חי ויחסים על אותו מסך" },
  { src: "/images/site-slots.webp", caption: "סלוטים של הספקים הגדולים" },
  { src: "/images/site-live-pitch.webp", caption: "רואים את כל המגרש, בלייב" },
  { src: "/images/site-live-casino.webp", caption: "רולטה וקזינו חי" },
  { src: "/images/site-live-odds.webp", caption: "יחסים שמתעדכנים בכל התקפה" },
];

const STATS = [
  { value: "2018", label: "נוסד בלונדון" },
  { value: "24/7", label: "תמיכה בתוך האתר" },
  { value: "3", label: "יבשות: אירופה, אסיה והמזרח התיכון" },
  { value: "0", label: "סוכנים" },
];

const PAYOUT_POINTS = [
  { title: "משיכה ישירות מהחשבון", text: "מבצעים אותה לבד, בכל שעה, בלי לחכות לאישור של אף אחד." },
  { title: "הכסף אצלכם מיד", text: "תשלום הזכיות מיידי לאחר המשיכה, באותו אמצעי שבו הפקדתם." },
  { title: "הכל מתועד", text: "כל הפקדה, הימור ומשיכה רשומים בחשבון האישי שלכם." },
  { title: "תמיכה 24/7", text: "צוות דובר עברית זמין בצ'אט בתוך האתר, מסביב לשעון." },
];

const BADGES = [
  { title: "אתר אירופאי", text: "נוסד בלונדון, פעיל מאז 2018" },
  { title: "תשלום מיידי", text: "הזכיות ישירות אליכם" },
  { title: "תמיכה 24/7", text: "צ'אט בתוך האתר" },
  { title: "בלי סוכנים", text: "אתם בשליטה מלאה" },
];

const FAQ = HOME_FAQ;

function goToSignup() {
  const input = document.querySelector<HTMLInputElement>("#signup input");
  addEventListener("scrollend", () => input?.focus({ preventScroll: true }), { once: true });
  document.getElementById("signup")?.scrollIntoView({ behavior: "smooth" });
}

function EnterCta() {
  return (
    <button className="cta-btn enter-cta" onClick={goToSignup} type="button">
      הכנסו עכשיו
    </button>
  );
}

function Chevron() {
  return (
    <svg aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" viewBox="0 0 24 24">
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

function Hero() {
  const video = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const mobile = window.matchMedia("(max-width: 768px)").matches;
    element.src = `/videos/hero${mobile ? "-mobile" : ""}.mp4`;
    element.play().catch(() => undefined);
  }, []);

  return (
    <section className="hero-section" id="top">
      <video aria-hidden="true" className="hero-video" loop muted playsInline poster="/images/hero-bg.webp" preload="none" ref={video} />
      <div className="hero-content">
        <p className="hero-kicker">אתר אירופאי · נוסד בלונדון ב-2018 · בלי סוכנים</p>
        <h1 className="hero-headline">100% בונוס על ההפקדה הראשונה</h1>
        <p className="hero-promise">ועד 20% החזר חודשי על הפסדים</p>
        <a className="cta-btn" href={SIGNUP}>הירשמו לאתר</a>
      </div>
      <a aria-label="גללו למטה" className="scroll-arrow" href="#site-tour">
        <svg aria-hidden="true" className="size-full" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" viewBox="0 0 24 24">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </a>
    </section>
  );
}

function SiteTour() {
  const track = useRef<HTMLUListElement | null>(null);

  const move = (direction: 1 | -1) => {
    const list = track.current;
    const first = list?.firstElementChild as HTMLElement | null;
    if (!list || !first) return;
    const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
    list.scrollBy({ behavior: "smooth", left: -direction * (first.offsetWidth + gap) });
  };

  return (
    <section aria-labelledby="site-tour-title" className="site-tour" id="site-tour">
      <div className="max-w-6xl mx-auto flex flex-col gap-10">
        {TESTIMONIALS.length > 0 ? (
          <div className="flex flex-col gap-8">
            <div className="text-center flex flex-col gap-4">
              <h2 className="section-title" id="site-tour-title">השחקנים שלנו מספרים</h2>
              <p className="section-lead">בלי תסריט ובלי פילטרים. ככה נשמעת חוויה של מי שמשחק אצלנו.</p>
            </div>
            <ul className="testimonials">
              {TESTIMONIALS.map((item) => (
                <li key={`${item.name}-${item.city}`}>
                  <blockquote>{item.text}</blockquote>
                  <footer>
                    <span aria-hidden="true" className="testimonials__avatar">{item.name.charAt(0)}</span>
                    <span className="testimonials__who">
                      <b>{item.name}, {item.age}</b>
                      <span>{item.city}</span>
                    </span>
                  </footer>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="text-center flex flex-col gap-4">
            <h2 className="section-title" id="site-tour-title">ככה זה נראה מבפנים</h2>
          </div>
        )}
        <div className="relative">
          <ul className="tour-track" ref={track}>
            {TOUR.map((item) => (
              <li key={item.src}>
                <div className="tour-phone">
                  <img alt={item.caption} height={640} loading="lazy" src={item.src} width={320} />
                </div>
                <p>{item.caption}</p>
              </li>
            ))}
          </ul>
          <button aria-label="הקודם" className="tour-arrow start-0" onClick={() => move(-1)} type="button">
            <Chevron />
          </button>
          <button aria-label="הבא" className="tour-arrow end-0 [&_svg]:rotate-180" onClick={() => move(1)} type="button">
            <Chevron />
          </button>
        </div>
        <EnterCta />
      </div>
    </section>
  );
}

function About() {
  return (
    <section aria-labelledby="about-title" className="about">
      <div className="max-w-5xl mx-auto flex flex-col gap-10">
        <div className="text-center flex flex-col gap-4">
          <h2 className="section-title" id="about-title">אתר אירופאי שנותן גישה לקהל הישראלי</h2>
          <p className="section-lead">
            <span dir="ltr">Scottbet</span> נוסד בשנת 2018 בלונדון, ובשנת 2021 פתח את שעריו לשוק הישראלי. היום האתר משרת לקוחות ממגוון רחב של שווקים באירופה, באסיה ובמזרח התיכון. ההצלחה לא איחרה לבוא, בזכות ניהול קפדני של צוות מנהלים, אנשי טכנולוגיה ונותני שירות לקוחות נאמנים.
          </p>
        </div>
        <ul className="about-stats">
          {STATS.map((stat) => (
            <li key={stat.label}>
              <b>{stat.value}</b>
              <span>{stat.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function WhyUs() {
  return (
    <section aria-labelledby="why-us-title" className="why-us">
      <div className="max-w-5xl mx-auto flex flex-col gap-10">
        <div className="text-center flex flex-col gap-4">
          <h2 className="section-title" id="why-us-title">תשלום זכיות מיידי לאחר המשיכה</h2>
          <p className="section-lead">ההפקדה קלה בכל מקום. המבחן האמיתי הוא הרגע שבו רוצים את הכסף. אצלנו הוא מגיע מיד.</p>
        </div>
        <ul className="payout-points">
          {PAYOUT_POINTS.map((point) => (
            <li key={point.title}>
              <b>{point.title}</b>
              <span>{point.text}</span>
            </li>
          ))}
        </ul>
        {PAYOUT_PROOFS.length > 0 ? (
          <div className="flex flex-col gap-5">
            <h3 className="payout-proofs-title">זכיות ששולמו לאחרונה</h3>
            <ul className="payout-proofs">
              {PAYOUT_PROOFS.map((proof) => (
                <li key={proof.image}>
                  <img alt={proof.caption} loading="lazy" src={proof.image} />
                  <p>{proof.caption}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <ul className="trust-badges">
          {BADGES.map((badge) => (
            <li key={badge.title}>
              <b>{badge.title}</b>
              <span>{badge.text}</span>
            </li>
          ))}
        </ul>
        <EnterCta />
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section aria-labelledby="faq-title" className="faq" id="faq">
      <div className="max-w-3xl mx-auto flex flex-col gap-8">
        <h2 className="section-title text-center" id="faq-title">שאלות נפוצות</h2>
        <div className="flex flex-col gap-3">
          {FAQ.map((item) => (
            <details key={item.q}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function validate(name: string, phone: string, ageConfirmed: boolean): string {
  if (name.trim().length < 2) return "נא להזין שם מלא";
  if (!/^\+?\d{9,15}$/.test(phone.replace(/[\s-]/g, ""))) return "מספר טלפון לא תקין";
  if (!ageConfirmed) return "יש לאשר גיל 18+";
  return "";
}

function BonusForm({ placement }: { placement: string }) {
  const [done, setDone] = useState(false);
  const [status, setStatus] = useState<"idle" | "sending">("idle");
  const [error, setError] = useState("");
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SIGNED_KEY) === "1") setDone(true);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const token = useRef("");

  useEffect(() => {
    fetch("/api/form-token")
      .then((r) => r.json())
      .then((d: { token?: string }) => {
        token.current = d.token ?? "";
      })
      .catch(() => undefined);
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token.current) {
      const d = (await fetch("/api/form-token").then((r) => r.json()).catch(() => ({}))) as { token?: string };
      token.current = d.token ?? "";
    }
    const data = new FormData(event.currentTarget);
    const payload = {
      name: String(data.get("name") ?? ""),
      phone: String(data.get("phone") ?? ""),
      ageConfirmed: data.get("ageConfirmed") === "on",
      source: firstTouch().search,
      referrer: firstTouch().referrer,
      placement,
      eventId: newEventId("reg"),
      wd: navigator.webdriver === true || /HeadlessChrome/.test(navigator.userAgent),
      token: token.current,
      website: String(data.get("website") ?? ""),
    };
    const problem = validate(payload.name, payload.phone, payload.ageConfirmed);
    if (problem) {
      setError(problem);
      return;
    }
    const tab = window.open("", "_blank");
    setStatus("sending");
    setError("");
    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(25000),
      }).catch((failure: unknown) => {
        throw new Error(failure instanceof Error && failure.name === "TimeoutError" ? "השליחה לוקחת יותר מדי זמן, נסו שוב" : "אין חיבור לאינטרנט, נסו שוב");
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string; count?: boolean };
      if (!response.ok) throw new Error(body.error || "שגיאה בשליחה, נסו שוב");
      if (tab) {
        tab.opener = null;
        tab.location.href = siteUrl();
      }
      if (body.count) trackPixel("CompleteRegistration", payload.eventId);
      setOpened(Boolean(tab));
      setStatus("idle");
      setDone(true);
      try {
        sessionStorage.setItem(SIGNED_KEY, "1");
      } catch {
        /* storage unavailable */
      }
    } catch (failure) {
      tab?.close();
      setStatus("idle");
      setError(failure instanceof Error ? failure.message : "שגיאה בשליחה, נסו שוב");
    }
  };

  if (done) {
    return (
      <div className="bonus-done" role="status">
        <p className="text-ink-950 md:text-3xl text-2xl font-black">{opened ? "נרשמתם! האתר נפתח בחלון חדש" : "נרשמתם!"}</p>
        <p className="text-ink-600">השלימו באתר את ההרשמה והבונוס יחכה לכם בהפקדה הראשונה.</p>
        <a className="cta-btn" href={siteUrl()} rel="noopener" target="_blank">
          {opened ? "לא נפתח? לחצו כאן" : "כניסה לאתר"}
        </a>
      </div>
    );
  }

  return (
    <form aria-label="קבלת בונוס - תחתון" className="bonus-form" noValidate onSubmit={submit}>
      <input aria-label="שם מלא" autoComplete="name" maxLength={100} name="name" placeholder="שם מלא" />
      <input aria-label="טלפון נייד" autoComplete="tel" dir="ltr" inputMode="tel" maxLength={20} name="phone" placeholder="טלפון נייד" type="tel" />
      <input aria-hidden="true" autoComplete="off" className="hp-field" name="website" tabIndex={-1} />
      <label className="bonus-consent">
        <input name="ageConfirmed" type="checkbox" />
        <span>אני מעל גיל 18 ומאשר/ת קבלת פניות לגבי ההטבה</span>
      </label>
      {error ? <p className="text-red-600 font-bold" role="alert">{error}</p> : null}
      <button className="cta-btn" disabled={status === "sending"} type="submit">
        {status === "sending" ? "שולחים..." : "קבלו 100% בונוס"}
      </button>
    </form>
  );
}

function PaymentMethods() {
  return (
    <ul aria-label="אמצעי תשלום" className="payment-methods">
      <li aria-label="Visa" title="Visa"><img alt="" src="/images/pay/visa.svg" /></li>
      <li aria-label="Mastercard" title="Mastercard"><img alt="" src="/images/pay/mastercard.svg" /></li>
      <li aria-label="American Express" title="American Express"><img alt="" src="/images/pay/americanexpress.svg" /></li>
      <li aria-label="Bit" title="Bit"><span className="font-black bit-mark" dir="ltr">bit</span></li>
      <li aria-label="PayBox" title="PayBox"><span className="font-black paybox-mark" dir="ltr">PayBox</span></li>
      <li aria-label="קריפטו" title="קריפטו">
        <img alt="" src="/images/pay/bitcoin.svg" />
        <span className="text-black/70 text-sm font-bold">קריפטו</span>
      </li>
    </ul>
  );
}

function Signup() {
  return (
    <section aria-labelledby="signup-title" className="lead-form" id="signup">
      <div className="max-w-xl w-full flex flex-col gap-8 text-center">
        <div className="flex flex-col gap-4">
          <h2 className="section-title" id="signup-title">קבלו את ההטבה</h2>
          <p className="section-lead">
            100% בונוס על ההפקדה הראשונה ועד 20% החזר חודשי על הפסדים. השאירו פרטים, האתר נפתח בחלון חדש ומשלימים שם את ההרשמה.
          </p>
        </div>
        <div className="form-card">
          <BonusForm placement="footer" />
        </div>
        <div aria-labelledby="payments-title" className="flex flex-col gap-4" role="region">
          <h3 className="text-white font-bold md:text-xl text-lg" id="payments-title">אמצעי תשלום להפקדה ולמשיכה</h3>
          <PaymentMethods />
        </div>
      </div>
    </section>
  );
}

function Home() {
  return (
    <>
      <Nav home />
      <main>
        <Hero />
        <SiteTour />
        <About />
        <WhyUs />
        <Faq />
        <DemoGames />
        <Signup />
      </main>
      <SiteFooter home />
      <WhatsappFab />
    </>
  );
}

const REGISTER_POINTS = [
  { title: "תשלום מיידי", text: "הזכיות ישירות אליכם" },
  { title: "בלי סוכנים", text: "אתם מול האתר" },
  { title: "תמיכה 24/7", text: "צוות דובר עברית" },
];

/** Stand-alone signup page for paid campaigns: one goal, no distractions. */
function RegisterPage() {
  return (
    <>
      <nav>
        <a aria-label="scottbet, עמוד הבית" href="/">
          <img alt="scottbet" className="h-7 md:h-9 w-auto" height={36} src="/images/brand-logo.svg" width={198} />
        </a>
      </nav>
      <main>
        <section aria-labelledby="register-title" className="lead-form register" id="signup">
          <div className="register__grid">
            <div className="register__pitch">
              <p className="hero-kicker">אתר אירופאי · נוסד בלונדון ב-2018 · בלי סוכנים</p>
              <h1 className="section-title" id="register-title">100% בונוס על ההפקדה הראשונה</h1>
              <p className="section-lead">ועד 20% החזר חודשי על הפסדים. משאירים שם וטלפון, האתר נפתח ומשלימים שם את ההרשמה.</p>
              <ul className="register__points">
                {REGISTER_POINTS.map((point) => (
                  <li key={point.title}>
                    <b>{point.title}</b>
                    <span>{point.text}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="register__form">
              <div className="form-card">
                <BonusForm placement="register" />
              </div>
              <p className="register__terms">ההטבות בכפוף לתקנון האתר · 18+ בלבד</p>
            </div>
          </div>
        </section>

        {TESTIMONIALS.length > 0 ? (
          <section aria-labelledby="register-reviews" className="site-tour register-reviews">
            <div className="max-w-6xl mx-auto flex flex-col gap-8">
              <h2 className="section-title text-center" id="register-reviews">השחקנים שלנו מספרים</h2>
              <ul className="testimonials">
                {TESTIMONIALS.slice(0, 3).map((item) => (
                  <li key={`${item.name}-${item.city}`}>
                    <blockquote>{item.text}</blockquote>
                    <footer>
                      <span aria-hidden="true" className="testimonials__avatar">{item.name.charAt(0)}</span>
                      <span className="testimonials__who">
                        <b>{item.name}, {item.age}</b>
                        <span>{item.city}</span>
                      </span>
                    </footer>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ) : null}

        <section aria-labelledby="register-pay" className="lead-form register-pay">
          <div className="max-w-xl w-full flex flex-col gap-4 text-center">
            <h2 className="text-white font-bold md:text-xl text-lg" id="register-pay">אמצעי תשלום להפקדה ולמשיכה</h2>
            <PaymentMethods />
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <img alt="scottbet" className="h-8 w-auto" height={32} loading="lazy" src="/images/brand-logo.svg" width={176} />
        <p>
          <b>18+</b> · הימרו באחריות. ההימורים מיועדים לבגירים בלבד וכרוכים בסיכון כספי. ההטבות כפופות לתקנון האתר.
        </p>
      </footer>
      <WhatsappFab />
    </>
  );
}

export default function App({ path }: { path: string }) {
  if (path.replace(/^\/+|\/+$/g, "") === "register") return <RegisterPage />;
  const page = findPage(path);
  return page ? <ArticlePage page={page} /> : <Home />;
}
