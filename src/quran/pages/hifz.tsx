import { useEffect, useState } from "react";
import { Link } from "@/quran/wouter-shim";
import { ChevronRight, Eye, EyeOff, Flame, Headphones, BookOpen, Check, RotateCcw } from "lucide-react";
import { useLanguage } from "@/quran/components/language-provider";
import { useSurahList } from "@/quran/hooks/useSurahList";
import { advancePlan, currentStreak, dayKey, dueSegments, newSegment, reviewSegment, todaysWird, type HifzPlan, type HifzSegment } from "@/quran/lib/hifz";
import { bumpStats, getHifz, getStats, saveHifz, type HifzState, type PersonalStats } from "@/quran/lib/personal-store";

const ayahCache = new Map<number, Promise<{ numberInSurah: number; text: string }[]>>();
function loadAyahs(surah: number) {
  if (!ayahCache.has(surah)) {
    ayahCache.set(surah, fetch(`/data/quran/quran-uthmani/${surah}.json`).then((r) => r.json())
      .then((j: { data: { ayahs: { numberInSurah: number; text: string }[] } }) => j.data.ayahs)
      .catch(() => { ayahCache.delete(surah); return []; }));
  }
  return ayahCache.get(surah) ?? Promise.resolve([]);
}

function AyahBlock({ surah, from, to, hidden }: { surah: number; from: number; to: number; hidden: boolean }) {
  const [ayahs, setAyahs] = useState<{ numberInSurah: number; text: string }[]>([]);
  const [shown, setShown] = useState<Record<number, boolean>>({});
  useEffect(() => { setShown({}); void loadAyahs(surah).then((all) => setAyahs(all.filter((a) => a.numberInSurah >= from && a.numberInSurah <= to))); }, [surah, from, to]);
  useEffect(() => setShown({}), [hidden]);
  return (
    <div className="space-y-2">
      {ayahs.map((a) => {
        const covered = hidden && !shown[a.numberInSurah];
        return (
          <button key={a.numberInSurah} type="button" onClick={() => hidden && setShown((s) => ({ ...s, [a.numberInSurah]: !s[a.numberInSurah] }))}
            className={`block w-full rounded-xl border border-border p-3 text-right quran-text text-xl leading-loose transition ${covered ? "bg-muted text-transparent select-none [text-shadow:0_0_12px_hsl(var(--foreground)/0.35)]" : "bg-background text-foreground"}`}>
            {a.text} <span className="text-sm text-primary">﴿{a.numberInSurah}﴾</span>
          </button>
        );
      })}
    </div>
  );
}

export default function Hifz() {
  const { t: tr, dir } = useLanguage();
  const { surahs } = useSurahList();
  const [state, setState] = useState<HifzState>({ plan: null, segments: [], committedDays: [] });
  const [stats, setStats] = useState<PersonalStats>({ listenSeconds: 0, readSessions: 0, reviews: 0, activeDays: [] });
  const [hidden, setHidden] = useState(false);
  const [openReview, setOpenReview] = useState<string | null>(null);
  const [draft, setDraft] = useState<HifzPlan>({ surah: 114, nextAyah: 1, ayahsPerDay: 5, direction: "backward" });
  const today = dayKey(new Date());
  useEffect(() => { setState(getHifz()); setStats(getStats()); }, []);
  const update = (next: HifzState) => { setState(next); saveHifz(next); setStats(getStats()); };
  const commit = (s: HifzState) => (s.committedDays.includes(today) ? s.committedDays : [...s.committedDays, today]);
  const lengthOf = (n: number) => surahs.find((s) => s.number === n)?.numberOfAyahs ?? 0;
  const nameOf = (n: number) => surahs.find((s) => s.number === n)?.name ?? String(n);

  const plan = state.plan;
  const wird = plan && lengthOf(plan.surah) ? todaysWird(plan, lengthOf(plan.surah)) : null;
  const doneToday = state.segments.some((s) => s.memorizedOn === today);
  const due = dueSegments(state.segments, today);
  const memorizedAyahs = state.segments.reduce((sum, s) => sum + (s.to - s.from + 1), 0);
  const streak = currentStreak(state.committedDays, today);

  function finishWird() {
    if (!plan || !wird) return;
    const next = advancePlan(plan, wird.to, lengthOf(plan.surah));
    update({ plan: next, segments: [...state.segments, newSegment(wird.surah, wird.from, wird.to, today)], committedDays: commit(state) });
  }
  function review(segment: HifzSegment, remembered: boolean) {
    bumpStats({ reviews: 1 });
    setOpenReview(null);
    update({ ...state, segments: state.segments.map((s) => (s.id === segment.id ? reviewSegment(s, today, remembered) : s)), committedDays: commit(state) });
  }

  const card = "rounded-2xl border border-border bg-card p-4 space-y-3";
  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-10 pt-2" dir={dir}>
      <div className="flex items-center gap-3">
        <Link href="/" className="text-muted-foreground hover:text-primary"><ChevronRight className="h-6 w-6" /></Link>
        <div>
          <h1 className="font-serif text-3xl font-bold text-primary">{tr("خطة الحفظ والمراجعة")}</h1>
          <p className="font-sans text-sm text-muted-foreground">{tr("ورد يومي وخطة حفظ")}</p>
        </div>
      </div>

      {/* personal stats, kept on this phone only */}
      <section className="grid grid-cols-3 gap-2 font-sans" aria-label={tr("إحصاءاتي")}>
        {[
          [<Flame key="f" className="h-5 w-5" />, streak, "أيام متتالية"],
          [<Check key="c" className="h-5 w-5" />, memorizedAyahs, "آية محفوظة"],
          [<RotateCcw key="r" className="h-5 w-5" />, stats.reviews, "مراجعة"],
          [<Headphones key="h" className="h-5 w-5" />, Math.round(stats.listenSeconds / 60), "دقيقة استماع"],
          [<BookOpen key="b" className="h-5 w-5" />, stats.readSessions, "مرة قراءة"],
          [<Flame key="d" className="h-5 w-5" />, state.committedDays.length, "يوم التزام"],
        ].map(([icon, value, label], i) => (
          <div key={i} className="rounded-xl border border-border bg-card p-3 text-center">
            <div className="flex justify-center text-accent">{icon}</div>
            <p className="text-xl font-bold text-primary">{String(value)}</p>
            <p className="text-[11px] text-muted-foreground">{tr(String(label))}</p>
          </div>
        ))}
      </section>
      <p className="text-center font-sans text-[11px] text-muted-foreground">{tr("الإحصاءات محفوظة على هاتفك فقط ولا تُرسل لأي جهة.")}</p>

      {!plan ? (
        <section className={card}>
          <h2 className="font-serif text-xl text-primary">{state.segments.length ? tr("أكملت الخطة، ابدأ خطة جديدة") : tr("ابدأ خطة الحفظ")}</h2>
          <label className="block space-y-1 font-sans text-sm"><span className="text-muted-foreground">{tr("ابدأ من سورة")}</span>
            <select value={draft.surah} onChange={(e) => setDraft({ ...draft, surah: Number(e.target.value), nextAyah: 1 })} className="w-full rounded-xl border border-border bg-background px-3 py-2" data-testid="select-hifz-surah">
              {surahs.map((s) => <option key={s.number} value={s.number}>{s.number}. {s.name}</option>)}
            </select></label>
          <div className="grid grid-cols-2 gap-2 font-sans text-sm">
            <label className="space-y-1"><span className="text-muted-foreground">{tr("عدد الآيات يومياً")}</span>
              <select value={draft.ayahsPerDay} onChange={(e) => setDraft({ ...draft, ayahsPerDay: Number(e.target.value) })} className="w-full rounded-xl border border-border bg-background px-3 py-2">
                {[1, 2, 3, 5, 7, 10, 15, 20].map((n) => <option key={n} value={n}>{n}</option>)}
              </select></label>
            <label className="space-y-1"><span className="text-muted-foreground">{tr("الاتجاه بعد السورة")}</span>
              <select value={draft.direction} onChange={(e) => setDraft({ ...draft, direction: e.target.value as HifzPlan["direction"] })} className="w-full rounded-xl border border-border bg-background px-3 py-2">
                <option value="backward">{tr("السورة السابقة (من جزء عم)")}</option>
                <option value="forward">{tr("السورة التالية")}</option>
              </select></label>
          </div>
          <button onClick={() => update({ ...state, plan: draft })} className="w-full rounded-xl bg-primary py-3 font-sans font-semibold text-primary-foreground" data-testid="button-start-plan">{tr("ابدأ الخطة")}</button>
        </section>
      ) : wird && (
        <section className={card}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-xl text-primary">{tr("ورد اليوم")}: {nameOf(wird.surah)} ({wird.from}–{wird.to})</h2>
            <button onClick={() => setHidden((h) => !h)} className="flex shrink-0 items-center gap-1 rounded-full border border-border px-3 py-1.5 font-sans text-xs" data-testid="button-hide-ayahs">
              {hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}{hidden ? tr("إظهار الآيات") : tr("إخفاء الآيات للاختبار")}
            </button>
          </div>
          {hidden && <p className="font-sans text-xs text-muted-foreground">{tr("سمّع الآية ثم اضغط عليها لتتأكد.")}</p>}
          <AyahBlock surah={wird.surah} from={wird.from} to={wird.to} hidden={hidden} />
          <div className="flex gap-2 font-sans text-sm">
            <Link href={`/quran-audio/${wird.surah}?ayah=${wird.from}`} className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-border py-2.5"><Headphones className="h-4 w-4" />{tr("استماع")}</Link>
            <button onClick={finishWird} disabled={doneToday} className="flex-[2] rounded-xl bg-primary py-2.5 font-semibold text-primary-foreground disabled:opacity-50" data-testid="button-finish-wird">
              {doneToday ? tr("أتممت ورد اليوم ✓") : tr("حفظت ورد اليوم")}</button>
          </div>
          <div className="flex justify-between font-sans text-xs text-muted-foreground">
            <span>{tr("{0} آيات يومياً", plan.ayahsPerDay)}</span>
            <button onClick={() => update({ ...state, plan: null })} className="underline">{tr("تغيير الخطة")}</button>
          </div>
        </section>
      )}

      <section className={card}>
        <h2 className="font-serif text-xl text-primary">{tr("المراجعة")} {due.length ? `(${due.length})` : ""}</h2>
        {due.length === 0 && <p className="font-sans text-sm text-muted-foreground">{state.segments.length ? tr("لا توجد مراجعة مستحقة اليوم. أحسنت!") : tr("ستظهر هنا المقاطع التي حفظتها لمراجعتها تلقائياً.")}</p>}
        {due.map((s) => (
          <div key={s.id} className="rounded-xl border border-border p-3 space-y-2">
            <button onClick={() => setOpenReview(openReview === s.id ? null : s.id)} className="flex w-full items-center justify-between font-sans text-sm">
              <span className="font-semibold text-foreground">{nameOf(s.surah)} ({s.from}–{s.to})</span>
              <span className="text-xs text-muted-foreground">{tr("حُفظ في")} {s.memorizedOn}</span>
            </button>
            {openReview === s.id && (
              <>
                <AyahBlock surah={s.surah} from={s.from} to={s.to} hidden />
                <div className="flex gap-2 font-sans text-sm">
                  <button onClick={() => review(s, true)} className="flex-1 rounded-xl bg-primary py-2 text-primary-foreground">{tr("راجعته جيداً")}</button>
                  <button onClick={() => review(s, false)} className="flex-1 rounded-xl border border-border py-2">{tr("أحتاج مراجعة")}</button>
                </div>
              </>
            )}
          </div>
        ))}
        {state.segments.length > 0 && <p className="font-sans text-xs text-muted-foreground">{tr("المحفوظ كله")}: {state.segments.length} {tr("مقطع")} · {tr("المقاطع تعود بعد ١ ثم ٣ ثم ٧ ثم ١٤ ثم ٣٠ يوماً.")}</p>}
      </section>
    </div>
  );
}
