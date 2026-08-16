"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  APP_TITLE,
  DISCLAIMER,
  MAX_KEYS,
  PROVIDERS,
  defaultModelFor,
  detectProviderFromKey,
  normalizeModelName,
  sanitizeApiKey,
  splitPastedKeys,
  type ProviderId,
} from "@/lib/constants";
import { clearByok, loadByok, saveByok } from "@/lib/byok";
import { type CaseItem, type SearchBags } from "@/lib/cases";
import {
  ACCEPT_FILES,
  extractFromFile,
  scrubBase64FromText,
  type AttachedImage,
} from "@/lib/extract";
import {
  buildReviewSystemPrompt,
  buildReviewUserPrompt,
  buildSystemPrompt,
  buildUserPrompt,
} from "@/lib/prompt";
import {
  looksLikeFullDecision,
  mergeIfEmpty,
  splitDecisionDump,
} from "@/lib/split-input";
import {
  DECISION_OUTCOMES,
  blankDecisionDraft,
  joinParties,
  type DecisionOutcome,
  outcomeOf,
} from "@/lib/decision-form";
import { translateApiError } from "@/lib/api-errors";
import { describeKeyPlan, describeProbeNote } from "@/lib/key-plan";
import {
  GUIDE_BAGS,
  GUIDE_CAUSE,
  GUIDE_CLAIM,
  GUIDE_DRAFT,
  GUIDE_FACTS,
  GUIDE_REVIEW,
  ROAD_BAGS,
  ROAD_CAUSE,
  ROAD_CLAIM,
  ROAD_DRAFT,
  ROAD_FACTS,
  ROAD_REVIEW,
} from "@/lib/guide-shot";
import { apiUrl } from "@/lib/api-base";
import {
  confidenceLabel,
  legalityLabel,
  parseReviewJson,
  type ReviewResult,
} from "@/lib/review";

const emptyBags = (): SearchBags => ({
  gripe: [],
  appeal: [],
  cases: [],
  statutes: [],
});

type SourceKey = "cause" | "claim" | "facts";

type AttachItem = {
  id: string;
  name: string;
  text: string;
  image?: AttachedImage;
};

type SourceBucket = {
  text: string;
  attaches: AttachItem[];
};

const emptySource = (): SourceBucket => ({
  text: "",
  attaches: [],
});

function sourceFileText(s: SourceBucket) {
  return s.attaches.map((a) => a.text).filter(Boolean).join("\n\n");
}

function sourceImages(s: SourceBucket) {
  return s.attaches.map((a) => a.image).filter(Boolean) as AttachedImage[];
}

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function draftFileName(ext: string) {
  return `고충의결서_초안_${new Date().toISOString().slice(0, 10)}.${ext}`;
}

/** 한글·메모장에서 깨지지 않도록 BOM을 붙인 텍스트 */
function downloadPlainText(filename: string, content: string) {
  const bom = "\uFEFF";
  downloadText(filename, bom + content, "text/plain;charset=utf-8");
}

function toDocHtml(text: string) {
  const esc = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const paras = esc
    .split(/\n/)
    .map((line) =>
      line.trim() === ""
        ? "<p>&nbsp;</p>"
        : `<p>${line.replace(/ {2}/g, "&nbsp;&nbsp;")}</p>`
    )
    .join("");
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:w="urn:schemas-microsoft-com:office:word" lang="ko">
<head><meta charset="utf-8" />
<title>고충민원 의결서</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]-->
<style>
body, p { font-family: '맑은 고딕','함초롬바탕','바탕',sans-serif; font-size: 11pt; line-height: 1.8; color: #111; margin: 0 0 0.35em; }
</style></head><body>${paras}</body></html>`;
}

async function ingestFiles(list: FileList | null): Promise<AttachItem[]> {
  if (!list?.length) return [];
  const items: AttachItem[] = [];
  for (const file of Array.from(list)) {
    const result = await extractFromFile(file);
    if (result.kind === "image") {
      items.push({
        id: result.image.id,
        name: file.name,
        text: `[첨부 이미지: ${file.name}]`,
        image: result.image,
      });
    } else {
      items.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        text: `----- 파일: ${file.name} -----\n${result.text}`,
      });
    }
  }
  return items;
}

function fitBox(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${Math.max(280, Math.min(el.scrollHeight + 4, window.innerHeight * 0.72))}px`;
}

function SourcePane({
  title,
  note,
  placeholder,
  value,
  onChange,
  attaches,
  onFiles,
  onRemove,
}: {
  title: string;
  note: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  attaches: AttachItem[];
  onFiles: (files: FileList | null) => void;
  onRemove: (id: string) => void;
}) {
  const boxRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    fitBox(boxRef.current);
  }, [value]);
  return (
    <div className="source-pane">
      <div className="source-head">
        <h3>
          {title}
          <span className="source-note">({note})</span>
        </h3>
        <label className="btn source-file-btn">
          파일 첨부
          <input
            type="file"
            accept={ACCEPT_FILES}
            multiple
            hidden
            onChange={(e) => {
              onFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <textarea
        ref={boxRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          onFiles(e.dataTransfer.files);
        }}
      />
      {!!attaches.length && (
        <ul className="attach-list">
          {attaches.map((a) => (
            <li key={a.id}>
              <span>{a.name}</span>
              <button
                type="button"
                className="btn ghost attach-del"
                onClick={() => onRemove(a.id)}
              >
                삭제
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PartyFields({
  label,
  placeholder,
  values,
  onChange,
}: {
  label: string;
  placeholder: string;
  values: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <div className="party-block">
      <div className="party-head">
        <span className="field-label">{label}</span>
        <button
          type="button"
          className="btn ghost party-add"
          onClick={() => onChange([...values, ""])}
        >
          +
        </button>
      </div>
      {values.map((v, i) => (
        <div className="party-row" key={`${label}-${i}`}>
          <input
            type="text"
            value={v}
            onChange={(e) => {
              const next = [...values];
              next[i] = e.target.value;
              onChange(next);
            }}
            placeholder={i === 0 ? placeholder : `${placeholder} ${i + 1}`}
          />
          {values.length > 1 && (
            <button
              type="button"
              className="btn ghost party-remove"
              onClick={() => onChange(values.filter((_, idx) => idx !== i))}
              aria-label="삭제"
            >
              −
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function RefList({
  title,
  items,
  empty,
}: {
  title: string;
  items: CaseItem[];
  empty: string;
}) {
  return (
    <div className="ref-block">
      <h3>
        {title} ({items.length})
      </h3>
      {!items.length ? (
        <p className="empty">{empty}</p>
      ) : (
        <ul className="ref-list">
          {items.map((it) => (
            <li key={it.id}>
              <a href={it.url} target="_blank" rel="noopener noreferrer">
                <div className="t">{it.title}</div>
                <div className="m">
                  {[it.agency, it.caseNo, it.date, it.outcome]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type KeySlot = {
  id: string;
  raw: string;
  provider: ProviderId | null;
  model: string;
  modelCount: number;
  note: string;
};

function newSlot(): KeySlot {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    raw: "",
    provider: null,
    model: "",
    modelCount: 0,
    note: "",
  };
}

export default function HomePage() {
  const [slots, setSlots] = useState<KeySlot[]>([newSlot()]);
  const [remember, setRemember] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [outcome, setOutcome] = useState<DecisionOutcome>("correction");
  const [respondents, setRespondents] = useState<string[]>([""]);
  const [applicants, setApplicants] = useState<string[]>([""]);
  const [cause, setCause] = useState<SourceBucket>(emptySource);
  const [claim, setClaim] = useState<SourceBucket>(emptySource);
  const [facts, setFacts] = useState<SourceBucket>(emptySource);
  const [bags, setBags] = useState<SearchBags>(emptyBags());
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [err, setErr] = useState("");
  const [progress, setProgress] = useState(0);
  const [review, setReview] = useState<ReviewResult | null>(null);
  const [outcomePicked, setOutcomePicked] = useState(false);

  const liveSlots = useMemo(
    () => slots.filter((s) => s.raw.trim().length >= 8 && s.provider),
    [slots]
  );
  useEffect(() => {
    const saved = loadByok();
    if (saved?.remember && (saved.keys?.length || saved.apiKey)) {
      const keys = saved.keys?.length
        ? saved.keys
        : [
            {
              provider: saved.provider,
              apiKey: saved.apiKey,
              model: saved.model,
            },
          ];
      setSlots(
        keys.map((k) => ({
          id: `${k.provider}-${Math.random().toString(36).slice(2, 6)}`,
          raw: k.apiKey,
          provider: k.provider,
          model: k.model || defaultModelFor(k.provider),
          modelCount: 0,
          note: `${PROVIDERS.find((p) => p.id === k.provider)?.simpleName || k.provider} 열쇠`,
        }))
      );
      setRemember(true);
    }
    const guide = new URLSearchParams(window.location.search).get("guide");
    if (guide === "keys") {
      setStep(2);
      setSlots([
        {
          id: "guide-gemini",
          raw: "AIzaDEMOKEY-NOT-REAL-XXXX",
          provider: "gemini",
          model: "gemini-2.5-flash",
          modelCount: 18,
          note: describeProbeNote("gemini", "gemini-2.5-flash", 18),
        },
        {
          id: "guide-ds",
          raw: "sk-DEMO-DEEPSEEK-NOT-A-REAL-KEY",
          provider: "deepseek",
          model: "deepseek-v4-flash",
          modelCount: 2,
          note: describeProbeNote("deepseek", "deepseek-v4-flash", 2),
        },
        {
          id: "guide-or",
          raw: "sk-or-v1-DEMO-NOT-A-REAL-KEY",
          provider: "openrouter",
          model: "anthropic/claude-sonnet-4",
          modelCount: 40,
          note: describeProbeNote("openrouter", "anthropic/claude-sonnet-4", 40),
        },
      ]);
    }
    if (guide === "review") {
      setStep(3);
      setSlots([
        {
          id: "guide-gemini",
          raw: "AIzaDEMOKEY-NOT-REAL-XXXX",
          provider: "gemini",
          model: "gemini-2.5-flash",
          modelCount: 18,
          note: describeProbeNote("gemini", "gemini-2.5-flash", 18),
        },
        {
          id: "guide-or",
          raw: "sk-or-v1-DEMO-NOT-A-REAL-KEY",
          provider: "openrouter",
          model: "anthropic/claude-sonnet-4",
          modelCount: 40,
          note: describeProbeNote("openrouter", "anthropic/claude-sonnet-4", 40),
        },
      ]);
      setRespondents(["기관"]);
      setApplicants(["ㅇㅇㅇ"]);
      setCause({ text: ROAD_CAUSE, attaches: [] });
      setClaim({ text: ROAD_CLAIM, attaches: [] });
      setFacts({ text: ROAD_FACTS, attaches: [] });
      setReview(ROAD_REVIEW);
      setOutcome("opinion");
      setOutcomePicked(true);
      setBags(ROAD_BAGS);
      setProgress(100);
      setStatus("검토가 끝났습니다. 추천을 확인한 뒤 시정권고 또는 의견표명을 골라 주세요.");
    }
    if (guide === "write") {
      setStep(3);
      setSlots([
        {
          id: "guide-gemini",
          raw: "AIzaDEMOKEY-NOT-REAL-XXXX",
          provider: "gemini",
          model: "gemini-2.5-flash",
          modelCount: 18,
          note: describeProbeNote("gemini", "gemini-2.5-flash", 18),
        },
        {
          id: "guide-or",
          raw: "sk-or-v1-DEMO-NOT-A-REAL-KEY",
          provider: "openrouter",
          model: "anthropic/claude-sonnet-4",
          modelCount: 40,
          note: describeProbeNote("openrouter", "anthropic/claude-sonnet-4", 40),
        },
      ]);
      setRespondents(["○○시장"]);
      setApplicants(["홍길동"]);
      setCause({ text: GUIDE_CAUSE, attaches: [] });
      setClaim({ text: GUIDE_CLAIM, attaches: [] });
      setFacts({ text: GUIDE_FACTS, attaches: [] });
      setReview(GUIDE_REVIEW);
      setOutcome("opinion");
      setOutcomePicked(true);
      setDraft(GUIDE_DRAFT);
      setBags(GUIDE_BAGS);
      setProgress(100);
      setStatus("초안이 준비되었습니다. 내용을 검토한 뒤 내려받으세요.");
    }
    if (guide === "done") {
      setStep(3);
      setSlots([
        {
          id: "guide-gemini",
          raw: "AIzaDEMOKEY-NOT-REAL-XXXX",
          provider: "gemini",
          model: "gemini-2.5-flash",
          modelCount: 18,
          note: describeProbeNote("gemini", "gemini-2.5-flash", 18),
        },
        {
          id: "guide-or",
          raw: "sk-or-v1-DEMO-NOT-A-REAL-KEY",
          provider: "openrouter",
          model: "anthropic/claude-sonnet-4",
          modelCount: 40,
          note: describeProbeNote("openrouter", "anthropic/claude-sonnet-4", 40),
        },
      ]);
      setRespondents(["기관"]);
      setApplicants(["ㅇㅇㅇ"]);
      setCause({ text: ROAD_CAUSE, attaches: [] });
      setClaim({ text: ROAD_CLAIM, attaches: [] });
      setFacts({ text: ROAD_FACTS, attaches: [] });
      setReview(ROAD_REVIEW);
      setOutcome("opinion");
      setOutcomePicked(true);
      setDraft(ROAD_DRAFT);
      setBags(ROAD_BAGS);
      setProgress(100);
      setStatus("초안이 준비되었습니다. 내용을 검토한 뒤 내려받으세요.");
    }
  }, []);

  function isConnected() {
    return liveSlots.length > 0;
  }

  function providerName(id: ProviderId | null | undefined) {
    if (!id) return "";
    return PROVIDERS.find((p) => p.id === id)?.simpleName || id;
  }

  function connectedSummary() {
    return describeKeyPlan(
      liveSlots.map((s) => ({
        provider: s.provider as ProviderId,
        apiKey: sanitizeApiKey(s.raw),
        model: s.model,
      }))
    );
  }

  function patchFromRaw(raw: string, prev: KeySlot): Partial<KeySlot> {
    const detected = detectProviderFromKey(raw);
    // sk- 는 챗GPT·딥시크가 같다. 사용자가 딥시크로 고른 칸은 유지.
    const provider =
      detected === "openai" && prev.provider === "deepseek"
        ? "deepseek"
        : detected || prev.provider;
    return {
      raw,
      provider,
      model: provider ? defaultModelFor(provider) : "",
      note:
        provider === "deepseek" && detected === "openai"
          ? "딥시크로 지정했습니다. 확인을 누르면 맞는지 봅니다."
          : detected
            ? `${providerName(detected)} 열쇠로 보입니다.`
            : raw.trim().length >= 8
              ? "왼쪽에서 회사를 골라 주세요."
              : "",
    };
  }

  function applyKeys(startIndex: number, keys: string[]) {
    setSlots((prev) => {
      const next = [...prev];
      let i = startIndex;
      for (const k of keys.slice(0, MAX_KEYS)) {
        if (i < next.length) {
          next[i] = { ...next[i], ...patchFromRaw(k, next[i]), id: next[i].id };
        } else if (next.length < MAX_KEYS) {
          next.push({ ...newSlot(), ...patchFromRaw(k, newSlot()) });
        }
        i += 1;
      }
      if (
        next.length < MAX_KEYS &&
        next.every((s) => sanitizeApiKey(s.raw).length >= 8)
      ) {
        next.push(newSlot());
      }
      return next.slice(0, MAX_KEYS);
    });
  }

  function updateSlot(id: string, patch: Partial<KeySlot>) {
    setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  async function probeSlot(slot: KeySlot): Promise<KeySlot> {
    const raw = sanitizeApiKey(slot.raw);
    const guessed = detectProviderFromKey(raw) || slot.provider;
    if (!guessed) {
      return { ...slot, provider: null, note: "어느 회사 열쇠인지 모르겠습니다." };
    }
    try {
      const res = await fetch(apiUrl("/api/probe"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": raw,
        },
        body: JSON.stringify({ provider: guessed }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return {
          ...slot,
          provider: guessed,
          model: defaultModelFor(guessed),
          note: data?.error || "모델을 확인하지 못했습니다. 기본 모델로 진행합니다.",
        };
      }
      const provider = (data.provider || guessed) as ProviderId;
      const chosen = data.chosen || defaultModelFor(provider);
      const count = (data.models || []).length;
      return {
        ...slot,
        provider,
        model: chosen,
        modelCount: count,
        note: describeProbeNote(provider, chosen, count),
      };
    } catch {
      return {
        ...slot,
        provider: guessed,
        model: defaultModelFor(guessed),
        note: "모델 확인에 실패했습니다. 기본 모델로 진행합니다.",
      };
    }
  }

  async function persistKey() {
    const filled = slots.filter((s) => s.raw.trim().length >= 8);
    if (!filled.length) {
      setErr("받은 열쇠를 한 개 이상 붙여넣으세요.");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      const next: KeySlot[] = [];
      for (const s of slots) {
        if (s.raw.trim().length < 8) {
          next.push(s);
          continue;
        }
        next.push(await probeSlot(s));
      }
      setSlots(next);
      const ok = next.filter((s) => s.raw.trim().length >= 8 && s.provider);
      if (!ok.length) {
        setErr("쓸 수 있는 열쇠가 없습니다.");
        return;
      }
      if (remember) {
        saveByok({
          provider: ok[0].provider as ProviderId,
          apiKey: sanitizeApiKey(ok[0].raw),
          model: ok[0].model,
          remember: true,
          keys: ok.map((s) => ({
            provider: s.provider as ProviderId,
            apiKey: sanitizeApiKey(s.raw),
            model: s.model,
          })),
        });
      } else {
        clearByok();
      }
      setStatus("");
      setStep(3);
    } finally {
      setBusy(false);
    }
  }

  function forgetKey() {
    clearByok();
    setSlots([newSlot()]);
    setRemember(false);
    setStatus("");
    setStep(2);
  }

  async function onSourceFiles(key: SourceKey, list: FileList | null) {
    if (!list?.length) return;
    setErr("");
    resetReview();
    try {
      const items = await ingestFiles(list);
      const apply = (prev: SourceBucket): SourceBucket => ({
        ...prev,
        attaches: [...prev.attaches, ...items].slice(-40),
      });
      if (key === "cause") setCause(apply);
      else if (key === "claim") setClaim(apply);
      else setFacts(apply);
    } catch (e: any) {
      setErr(e?.message || "파일 처리에 실패했습니다.");
    }
  }

  function cleanSourceText(raw: string) {
    return scrubBase64FromText(raw)
      .replace(/\[첨부 이미지:[^\]]*\]/g, " ")
      .trim();
  }

  function pickKeywords(text: string) {
    const cleaned = scrubBase64FromText(text);
    const words = cleaned
      .replace(/[^\uac00-\ud7a3a-zA-Z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2);
    const stop = new Set([
      "그리고",
      "그러나",
      "대한",
      "위해",
      "있는",
      "없는",
      "합니다",
      "입니다",
      "신청인",
      "피신청인",
      "관련",
      "경우",
      "따라",
    ]);
    const freq = new Map<string, number>();
    for (const w of words) {
      if (stop.has(w) || /^\d+$/.test(w)) continue;
      freq.set(w, (freq.get(w) || 0) + 1);
    }
    return [...freq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([w]) => w)
      .join(" ");
  }

  async function prepareForDraft(opts?: { reuseBags?: boolean }) {
    let causeText = cleanSourceText(cause.text);
    const causeFiles = cleanSourceText(sourceFileText(cause));
    let claimText = cleanSourceText(claim.text);
    const claimFiles = cleanSourceText(sourceFileText(claim));
    let factsText = cleanSourceText(facts.text);
    const factsFiles = cleanSourceText(sourceFileText(facts));
    const dump = [causeText, causeFiles, claimText, claimFiles, factsText, factsFiles]
      .filter(Boolean)
      .join("\n\n");
    if (looksLikeFullDecision(dump)) {
      const parts = splitDecisionDump(dump);
      causeText = mergeIfEmpty(causeText, parts.cause);
      claimText = mergeIfEmpty(claimText, parts.claim);
      factsText = mergeIfEmpty(factsText, parts.facts);
    }
    const extractedLen = (causeFiles + claimFiles + factsFiles).replace(/\s/g, "").length;
    if (
      (cause.attaches.length || claim.attaches.length || facts.attaches.length) &&
      extractedLen < 40 &&
      !sourceImages(cause).length &&
      !sourceImages(claim).length &&
      !sourceImages(facts).length
    ) {
      throw new Error(
        "첨부에서 글을 거의 읽지 못했습니다. 한글은 hwpx, 워드는 docx, 또는 PDF로 다시 넣어 주세요."
      );
    }
    const images = [
      ...sourceImages(cause).slice(0, 4).map((img) => ({
        name: `[신청원인] ${img.name}`,
        dataUrl: img.dataUrl,
      })),
      ...sourceImages(claim).slice(0, 4).map((img) => ({
        name: `[피신청인의 주장] ${img.name}`,
        dataUrl: img.dataUrl,
      })),
      ...sourceImages(facts).slice(0, 4).map((img) => ({
        name: `[사실관계] ${img.name}`,
        dataUrl: img.dataUrl,
      })),
    ].slice(0, 10);

    const hasAny = !!(
      causeText ||
      causeFiles ||
      claimText ||
      claimFiles ||
      factsText ||
      factsFiles ||
      images.length ||
      joinParties(respondents) ||
      joinParties(applicants)
    );
    if (!hasAny) {
      return {
        blank: blankDecisionDraft({
          outcome,
          applicant: joinParties(applicants),
          respondent: joinParties(respondents),
        }),
      };
    }

    const q = (
      [
        joinParties(respondents),
        pickKeywords(
          `${causeText} ${causeFiles} ${claimText} ${claimFiles} ${factsText} ${factsFiles}`
        ),
      ]
        .filter(Boolean)
        .join(" ") || "고충민원"
    ).trim();
    let nextBags = emptyBags();
    if (opts?.reuseBags) {
      nextBags = bags;
    } else {
      try {
        const res = await fetch(
          apiUrl(`/api/cases?q=${encodeURIComponent(q)}`)
        );
        const data = await res.json().catch(() => ({}));
        if (data?.ok && data.bags) nextBags = data.bags;
      } catch {
        /* 참고 검색 실패해도 초안은 진행 */
      }
      setBags(nextBags);
    }
    return {
      images,
      causeText,
      causeFiles,
      claimText,
      claimFiles,
      factsText,
      factsFiles,
      bags: nextBags,
      systemPrompt: buildSystemPrompt(outcome),
      userPrompt: buildUserPrompt({
        complaintText: causeText,
        complaintFiles: causeFiles,
        respondentClaimText: claimText,
        respondentClaimFiles: claimFiles,
        factsText,
        factsFiles,
        respondent: joinParties(respondents),
        applicant: joinParties(applicants),
        outcome,
        bags: nextBags,
        allowExpand: true,
        gripeScarce: nextBags.gripe.length < 2,
        review,
      }),
    };
  }

  function resetReview() {
    setReview(null);
    setOutcomePicked(false);
  }

  async function callDraftApi(payload: {
    systemPrompt: string;
    userPrompt: string;
    images: { name: string; dataUrl: string }[];
    mode?: "draft" | "review";
    onProgress?: (pct: number, label: string) => void;
  }) {
    const panel = liveSlots.map((s) => ({
      provider: s.provider as ProviderId,
      apiKey: sanitizeApiKey(s.raw),
      model: normalizeModelName(
        s.provider as ProviderId,
        s.model || defaultModelFor(s.provider as ProviderId)
      ),
    }));
    const res = await fetch(apiUrl("/api/draft"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        "x-api-key": panel[0].apiKey,
      },
      signal: AbortSignal.timeout(
        payload.mode === "review" ? 285000 : 290000
      ),
      body: JSON.stringify({
        provider: panel[0].provider,
        model: panel[0].model,
        systemPrompt: payload.systemPrompt,
        userPrompt: payload.userPrompt,
        images: payload.images,
        panel,
        mode: payload.mode || "draft",
      }),
    });
    const ctype = res.headers.get("content-type") || "";
    if (ctype.includes("text/event-stream") && res.body) {
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let finished = "";
      let note = "";
      let hold = payload.mode === "review" ? 18 : 22;
      let cap = hold + 40;
      let label = "작성하는 중입니다. 잠시만 기다려 주세요…";
      const tick = setInterval(() => {
        if (hold < Math.min(90, cap)) {
          hold += 1;
          payload.onProgress?.(hold, label);
        }
      }, 2000);
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const chunks = buf.split("\n\n");
          buf = chunks.pop() || "";
          for (const chunk of chunks) {
            const line = chunk
              .split("\n")
              .map((l) => l.trim())
              .find((l) => l.startsWith("data:"));
            if (!line) continue;
            let ev: any;
            try {
              ev = JSON.parse(line.slice(5).trim());
            } catch {
              continue;
            }
            if (ev.type === "progress") {
              const pct = Number(ev.pct) || hold;
              hold = Math.max(hold, pct);
              cap = Math.min(90, hold + 40);
              label = ev.label || label;
              payload.onProgress?.(hold, label);
            } else if (ev.type === "done") {
              finished = String(ev.draft || "");
              note = ev.note || "";
            } else if (ev.type === "error") {
              throw new Error(ev.error || "생성 중 오류가 났습니다.");
            }
          }
        }
      } finally {
        clearInterval(tick);
      }
      if (!finished) {
        throw new Error(
          payload.mode === "review"
            ? "검토 응답이 중간에 끊겼습니다. 잠시 후 다시 눌러 주세요. 토큰이 바닥나서가 아닙니다."
            : "작성 응답이 중간에 끊겼습니다. 잠시 후 다시 눌러 주세요."
        );
      }
      return { text: finished, note };
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data?.error || `실패 (${res.status})`);
    }
    return { text: String(data.draft || ""), note: data.note || "" };
  }

  async function runReview() {
    setErr("");
    setStatus("");
    setProgress(0);
    resetReview();
    if (!liveSlots.length) {
      setErr("먼저 인공지능 열쇠를 연결하세요.");
      setStep(2);
      return;
    }
    setBusy(true);
    try {
      setProgress(8);
      setStatus("자료를 읽고 있습니다…");
      const prepared = await prepareForDraft();
      if ("blank" in prepared && prepared.blank) {
        throw new Error("신청원인·피신청인 주장·사실관계 중 하나 이상을 넣어 주세요.");
      }
      setProgress(18);
      setStatus("위법 여부와 의결 유형을 살피는 중입니다…");
      const { text, note } = await callDraftApi({
        mode: "review",
        systemPrompt: buildReviewSystemPrompt(),
        userPrompt: buildReviewUserPrompt({
          complaintText: prepared.causeText || "",
          complaintFiles: prepared.causeFiles || "",
          respondentClaimText: prepared.claimText || "",
          respondentClaimFiles: prepared.claimFiles || "",
          factsText: prepared.factsText || "",
          factsFiles: prepared.factsFiles || "",
          respondent: joinParties(respondents),
          applicant: joinParties(applicants),
          bags: prepared.bags || emptyBags(),
        }),
        images: [],
        onProgress: (pct, label) => {
          setProgress(Math.max(18, Math.min(92, pct)));
          if (label) setStatus(label);
        },
      });
      const next = parseReviewJson(text);
      setReview(next);
      setOutcome(next.recommend);
      setOutcomePicked(false);
      setProgress(100);
      setStatus(
        note
          ? `검토가 끝났습니다. ${note} 추천을 확인한 뒤 유형을 골라 주세요.`
          : "검토가 끝났습니다. 추천을 확인한 뒤 시정권고 또는 의견표명을 골라 주세요."
      );
    } catch (e: any) {
      setErr(translateApiError(e?.message || "검토 중 오류가 났습니다."));
    } finally {
      setBusy(false);
    }
  }

  async function runGenerate() {
    setErr("");
    setStatus("");
    setProgress(0);
    if (!liveSlots.length) {
      setErr("먼저 인공지능 열쇠를 연결하세요.");
      setStep(2);
      return;
    }
    if (!review || !outcomePicked) {
      setErr("먼저 「내용 검토」를 한 뒤, 시정권고 또는 의견표명을 골라 주세요.");
      return;
    }

    setBusy(true);
    try {
      setProgress(8);
      setStatus("비슷한 의결을 찾는 중입니다…");
      const prepared = await prepareForDraft({ reuseBags: true });
      if ("blank" in prepared && prepared.blank) {
        setDraft(prepared.blank);
        setProgress(100);
        setStatus("입력한 내용이 없어 빈 서식만 열었습니다.");
        return;
      }
      setProgress(22);
      setStatus("의결서 초안을 작성하는 중입니다…");
      const { text, note } = await callDraftApi({
        systemPrompt: prepared.systemPrompt || buildSystemPrompt(outcome),
        userPrompt: prepared.userPrompt || "",
        images: prepared.images || [],
        onProgress: (pct, label) => {
          setProgress(Math.max(22, Math.min(96, pct)));
          if (label) setStatus(label);
        },
      });
      setDraft(text);
      setProgress(100);
      setStatus(
        note
          ? `초안이 준비되었습니다. ${note}`
          : "초안이 준비되었습니다. 내용을 검토한 뒤 내려받으세요."
      );
    } catch (e: any) {
      setErr(translateApiError(e?.message || "생성 중 오류가 났습니다."));
    } finally {
      setBusy(false);
    }
  }

  if (step === 1) {
    return (
      <div className="landing">
        <main className="landing-main">
          <h1>
            <span className="landing-title-blue">고충민원</span>
            <br />
            의결서 초안 생성기
          </h1>
          <p className="landing-lead">
            신속한 고충민원 해결을 위해
            <br />
            의결서 초안을 생성해 드립니다.
          </p>
          <button type="button" className="landing-cta" onClick={() => setStep(2)}>
            시작하기 →
          </button>

          <div className="landing-grid">
            <article>
              <h2>법령</h2>
              <p>
                부패방지권익위법 제46조 제1항 시정권고,
                <br />
                제2항 의견표명
              </p>
            </article>
            <article>
              <h2>구성</h2>
              <p>
                주문, 신청원인, 피신청인의 주장,
                <br />
                사실관계, 판단, 결론
              </p>
            </article>
            <article>
              <h2>보안</h2>
              <p>
                민원 정보는 저장하지 않습니다.
                <br />
                페이지를 닫으면 입력 내용이 삭제됩니다.
              </p>
            </article>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <h1>{APP_TITLE}</h1>
          <p>국민권익위원회 고충민원 의결서 형식의 초안을 만듭니다.</p>
        </div>
      </header>

      <nav className="stepper" aria-label="작성 단계">
        <span>1 안내</span>
        <span className="sep">→</span>
        <span className={step === 2 ? "on" : ""}>2 열쇠</span>
        <span className="sep">→</span>
        <span className={step === 3 ? "on" : ""}>3 작성</span>
      </nav>

      {step === 2 && (
        <section className="card">
          <h2>인공지능 열쇠 연결</h2>
          <details className="where-keys">
            <summary>열쇠는 어디서 받나요?</summary>
            <ul className="where-keys-list">
              {PROVIDERS.map((p) => (
                <li key={p.id}>
                  <a href={p.docsUrl} target="_blank" rel="noreferrer">
                    {p.simpleName}
                  </a>
                  <span>{p.blurb}</span>
                </li>
              ))}
            </ul>
          </details>
          {liveSlots.length > 0 && (
            <p className="key-plan">
              {describeKeyPlan(liveSlots as { provider: ProviderId }[])}
            </p>
          )}

          <div className="key-rows">
            {slots.map((slot, i) => (
              <div className="key-block" key={slot.id}>
                <div className="key-row">
                  <select
                    className="key-provider"
                    aria-label={`${i + 1}번 회사`}
                    value={slot.provider || ""}
                    onChange={(e) => {
                      const id = (e.target.value || null) as ProviderId | null;
                      updateSlot(slot.id, {
                        provider: id,
                        model: id ? defaultModelFor(id) : "",
                        note: id
                          ? `${providerName(id)}으로 지정했습니다.`
                          : "",
                      });
                    }}
                  >
                    <option value="">자동</option>
                    {PROVIDERS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.simpleName}
                      </option>
                    ))}
                  </select>
                  <input
                    type="password"
                    autoComplete="off"
                    placeholder={
                      i === 0
                        ? "열쇠를 붙여넣으세요 (여러 개면 줄바꿈)"
                        : `${i + 1}번째 열쇠`
                    }
                    value={slot.raw}
                    onPaste={(e) => {
                      const text = e.clipboardData.getData("text");
                      const keys = splitPastedKeys(text);
                      if (keys.length > 1) {
                        e.preventDefault();
                        applyKeys(i, keys);
                      }
                    }}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (/[\r\n;]/.test(v)) {
                        const keys = splitPastedKeys(v);
                        if (keys.length) applyKeys(i, keys);
                        return;
                      }
                      updateSlot(slot.id, patchFromRaw(v, slot));
                    }}
                  />
                  <button
                    type="button"
                    className="btn secondary key-check"
                    disabled={busy || sanitizeApiKey(slot.raw).length < 8}
                    onClick={async () => {
                      setBusy(true);
                      setErr("");
                      try {
                        const next = await probeSlot({
                          ...slot,
                          raw: slot.raw,
                        });
                        updateSlot(slot.id, next);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    확인
                  </button>
                  {slots.length > 1 && (
                    <button
                      type="button"
                      className="btn ghost key-remove"
                      aria-label="이 칸 지우기"
                      onClick={() =>
                        setSlots((prev) => {
                          const left = prev.filter((s) => s.id !== slot.id);
                          return left.length ? left : [newSlot()];
                        })
                      }
                    >
                      −
                    </button>
                  )}
                </div>
                {slot.note && <p className="key-row-note">{slot.note}</p>}
              </div>
            ))}
          </div>
          {slots.length < MAX_KEYS && (
            <button
              type="button"
              className="btn secondary"
              onClick={() => setSlots((prev) => [...prev, newSlot()])}
            >
              열쇠 칸 추가 ({slots.length}/{MAX_KEYS})
            </button>
          )}
          <label className="check">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => {
                const on = e.target.checked;
                setRemember(on);
                if (!on) clearByok();
              }}
            />
            <span>
              이 컴퓨터에 열쇠 기억하기 (다른 사람과 같이 쓰는 컴퓨터면 체크하지
              마세요)
            </span>
          </label>
          <div className="row nav-actions">
            <button type="button" className="btn secondary" onClick={() => setStep(1)}>
              이전
            </button>
            {isConnected() && (
              <button type="button" className="btn ghost" onClick={forgetKey}>
                열쇠 지우기
              </button>
            )}
            <button
              type="button"
              className="btn nav-next"
              disabled={busy}
              onClick={() => persistKey()}
            >
              {busy ? "모델 확인 중…" : "다음"}
            </button>
          </div>
          {err && <p className="status err">{err}</p>}
        </section>
      )}

      {step === 3 && (
        <>
          <div className="row connect-bar">
            <p className={`status ${isConnected() ? "ok" : "err"}`} style={{ margin: 0 }}>
              {isConnected()
                ? `연결됨 · ${connectedSummary()}`
                : "아직 연결되지 않았습니다."}
            </p>
            <button type="button" className="btn ghost" onClick={() => setStep(2)}>
              이전
            </button>
          </div>

          <section className="card">
            <h2>당사자</h2>
            <PartyFields
              label="피신청인"
              placeholder="예: ○○○시장"
              values={respondents}
              onChange={(v) => {
                setRespondents(v);
                resetReview();
              }}
            />
            <PartyFields
              label="신청인"
              placeholder="예: ○○○"
              values={applicants}
              onChange={(v) => {
                setApplicants(v);
                resetReview();
              }}
            />
          </section>

          <section className="card">
            <h2>이유에 넣을 자료</h2>
            <div className="source-stack">
              <SourcePane
                title="1. 신청원인"
                note="신청인이 구하는 바와 경위 등"
                placeholder="글을 입력하거나 파일을 끌어다 놓으세요."
                value={cause.text}
                onChange={(v) => {
                  setCause((s) => ({ ...s, text: v }));
                  resetReview();
                }}
                attaches={cause.attaches}
                onFiles={(files) => onSourceFiles("cause", files)}
                onRemove={(id) => {
                  setCause((s) => ({
                    ...s,
                    attaches: s.attaches.filter((a) => a.id !== id),
                  }));
                  resetReview();
                }}
              />
              <SourcePane
                title="2. 피신청인의 주장"
                note="기관 회신·답변서 등"
                placeholder="글을 입력하거나 파일을 끌어다 놓으세요."
                value={claim.text}
                onChange={(v) => {
                  setClaim((s) => ({ ...s, text: v }));
                  resetReview();
                }}
                attaches={claim.attaches}
                onFiles={(files) => onSourceFiles("claim", files)}
                onRemove={(id) => {
                  setClaim((s) => ({
                    ...s,
                    attaches: s.attaches.filter((a) => a.id !== id),
                  }));
                  resetReview();
                }}
              />
              <SourcePane
                title="3. 사실관계"
                note="조사관이 확인한 조사 내용"
                placeholder="글을 입력하거나 파일을 끌어다 놓으세요."
                value={facts.text}
                onChange={(v) => {
                  setFacts((s) => ({ ...s, text: v }));
                  resetReview();
                }}
                attaches={facts.attaches}
                onFiles={(files) => onSourceFiles("facts", files)}
                onRemove={(id) => {
                  setFacts((s) => ({
                    ...s,
                    attaches: s.attaches.filter((a) => a.id !== id),
                  }));
                  resetReview();
                }}
              />
            </div>
            <div className="row" style={{ marginTop: "0.35rem" }}>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={runReview}
              >
                {busy && !review ? `${Math.max(progress, 1)}% · 검토 중…` : "내용 검토"}
              </button>
              <button
                type="button"
                className="btn secondary"
                disabled={busy}
                onClick={() => {
                  setCause(emptySource());
                  setClaim(emptySource());
                  setFacts(emptySource());
                  setRespondents([""]);
                  setApplicants([""]);
                  setDraft("");
                  setBags(emptyBags());
                  setStatus("");
                  setErr("");
                  setProgress(0);
                  resetReview();
                }}
              >
                입력 비우기
              </button>
            </div>
            {review && (
              <div className="review-box">
                <p className="review-lead">
                  추천: <strong>{outcomeOf(review.recommend).label}</strong>
                  <span className="review-conf">
                    {" "}
                    · {confidenceLabel(review.confidence)}
                  </span>
                </p>
                {review.summary && <p className="review-summary">{review.summary}</p>}
                <p className="review-legal">
                  피신청인 처분: {legalityLabel(review.respondentLegality)}
                </p>
                {review.respondentNote && (
                  <p className="review-note">{review.respondentNote}</p>
                )}
                {review.whyRecommend && (
                  <p className="review-note">{review.whyRecommend}</p>
                )}
                {!!review.issues.length && (
                  <ul className="review-issues">
                    {review.issues.map((it, i) => (
                      <li key={`${it.point}-${i}`}>
                        <strong>{it.point}</strong>
                        {it.law ? ` · ${it.law}` : ""}
                        {it.illegal === true
                          ? " · 위반 가능"
                          : it.illegal === false
                            ? " · 위반으로 보기 어려움"
                            : ""}
                        {it.note ? ` — ${it.note}` : ""}
                      </li>
                    ))}
                  </ul>
                )}
                {!!review.applyLaws.length && (
                  <p className="review-note">
                    법령 후보: {review.applyLaws.join(", ")}
                  </p>
                )}
                {!!review.missing.length && (
                  <p className="review-note">더 볼 자료: {review.missing.join(", ")}</p>
                )}
                <p className="review-hint">
                  추천일 뿐 공식 결정이 아닙니다. 확인한 뒤 유형을 고르면 그 유형으로
                  의결서를 씁니다.
                </p>
                <div className="choice-grid two">
                  {DECISION_OUTCOMES.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      className={`choice ${
                        outcomePicked && outcome === o.id ? "active" : ""
                      } ${!outcomePicked && review.recommend === o.id ? "suggested" : ""}`}
                      onClick={() => {
                        setOutcome(o.id);
                        setOutcomePicked(true);
                      }}
                    >
                      <span className="k">
                        {o.label}
                        {review.recommend === o.id ? " · 추천" : ""}
                      </span>
                      <span className="d">
                        {o.law} · {o.standard}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="row" style={{ marginTop: "0.65rem" }}>
                  <button
                    type="button"
                    className="btn"
                    disabled={busy || !outcomePicked}
                    onClick={runGenerate}
                  >
                    {busy && review
                      ? `${Math.max(progress, 1)}% · 작성 중…`
                      : outcomePicked
                        ? `${outcomeOf(outcome).label} 초안 만들기`
                        : "유형을 고른 뒤 초안 만들기"}
                  </button>
                </div>
              </div>
            )}
            {(busy || progress > 0) && (
              <div
                className="progress-box"
                role="status"
                aria-live="polite"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
              >
                <div className="progress-head">
                  <strong>{progress}%</strong>
                  <span>{status || (busy ? "준비하는 중입니다…" : "")}</span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
                  />
                </div>
              </div>
            )}
            {status && !busy && progress === 0 && (
              <p className="status">{status}</p>
            )}
            {err && <p className="status err">{err}</p>}
          </section>

          <section className="card">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <h2>의결서 초안</h2>
              <div className="row">
                <button
                  type="button"
                  className="btn secondary"
                  disabled={!draft}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(draft);
                      setStatus("초안을 복사했습니다. 한글이나 워드에 붙여넣으세요.");
                    } catch {
                      setErr("복사가 안 됩니다. 텍스트로 받아 열어 주세요.");
                    }
                  }}
                >
                  복사
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  disabled={!draft}
                  onClick={() =>
                    downloadPlainText(draftFileName("txt"), draft)
                  }
                >
                  텍스트
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={!draft}
                  onClick={() =>
                    downloadText(
                      draftFileName("doc"),
                      toDocHtml(draft),
                      "application/msword;charset=utf-8"
                    )
                  }
                >
                  워드
                </button>
              </div>
            </div>
            <textarea
              className="draft-area"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="초안이 여기에 나타납니다."
            />
          </section>

          {(review || draft) && (
            <section className="card">
              <h2>참고한 자료</h2>
              <p className="sub" style={{ marginTop: 0 }}>
                공개된 유사 고충 의결·행정심판 재결·판결을 찾아 보여 줍니다. 고충
                의결 공개분이 적으면 재결·판결이 더 많이 나옵니다.
              </p>
              <RefList
                title="고충민원 의결"
                items={bags.gripe}
                empty="비슷한 공개 고충 의결을 찾지 못했습니다."
              />
              <RefList
                title="행정심판 재결"
                items={bags.appeal}
                empty="비슷한 행정심판 재결을 찾지 못했습니다."
              />
              <RefList
                title="판결"
                items={bags.cases}
                empty="비슷한 판결을 찾지 못했습니다."
              />
              <RefList title="법령" items={bags.statutes} empty="없음" />
            </section>
          )}
        </>
      )}

      <footer className="footer">{DISCLAIMER}</footer>
    </div>
  );
}
