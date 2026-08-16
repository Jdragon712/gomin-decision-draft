export type AttachedImage = {
  id: string;
  name: string;
  mime: string;
  dataUrl: string;
};

export type ExtractResult =
  | { kind: "text"; text: string }
  | { kind: "image"; image: AttachedImage }
  | { kind: "pdf"; text: string };

function normalizeMime(mime: string, fileName: string): string {
  const m = (mime || "").toLowerCase().trim();
  if (m === "image/jpg" || m === "image/pjpeg") return "image/jpeg";
  if (m.startsWith("image/")) return m;
  const n = fileName.toLowerCase();
  if (n.endsWith(".png")) return "image/png";
  if (n.endsWith(".webp")) return "image/webp";
  if (n.endsWith(".gif")) return "image/gif";
  if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
  if (n.endsWith(".bmp")) return "image/png";
  return "image/jpeg";
}

/** 브라우저에서 글·그림으로 풀 수 있는 형식. LLM은 추출된 글/이미지를 읽습니다. */
export const ACCEPT_FILES =
  ".pdf,.txt,.md,.csv,.tsv,.json,.html,.htm,.xml,.rtf,.log,.docx,.hwpx,.hwp,.pptx,.xlsx,.png,.jpg,.jpeg,.webp,.gif,.bmp,application/pdf,image/*,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation";

function stripXml(xml: string) {
  return xml
    .replace(/<w:p[\s>]/g, "\n<p ")
    .replace(/<hp:p[\s>]/g, "\n<p ")
    .replace(/<a:p[\s>]/g, "\n<p ")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function extractZipTexts(file: File, pathTest: (name: string) => boolean) {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const parts: string[] = [];
  const names = Object.keys(zip.files).sort();
  for (const name of names) {
    if (!pathTest(name) || zip.files[name].dir) continue;
    const xml = await zip.files[name].async("string");
    const text = stripXml(xml);
    if (text) parts.push(text);
  }
  return parts.join("\n\n").trim();
}

export async function extractFromFile(file: File): Promise<ExtractResult> {
  const name = file.name;
  const lower = name.toLowerCase();
  const type = file.type || "";

  if (
    type.startsWith("text/") ||
    /\.(txt|md|csv|tsv|json|html|htm|xml|rtf|log)$/i.test(lower)
  ) {
    return { kind: "text", text: await file.text() };
  }

  if (type === "application/pdf" || lower.endsWith(".pdf")) {
    return { kind: "pdf", text: await extractPdf(file) };
  }

  if (type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp)$/i.test(lower)) {
    const mime = normalizeMime(type, name);
    const dataUrl = await fileToResizedDataUrl(file, mime);
    return {
      kind: "image",
      image: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name,
        mime,
        dataUrl,
      },
    };
  }

  if (lower.endsWith(".docx")) {
    const text = await extractZipTexts(file, (n) => /word\/document\.xml$/i.test(n));
    if (!text) throw new Error(`${name}에서 글을 읽지 못했습니다.`);
    return { kind: "text", text };
  }

  if (lower.endsWith(".hwpx")) {
    const text = await extractZipTexts(
      file,
      (n) => /Contents\/section\d+\.xml$/i.test(n) || /Contents\/header\.xml$/i.test(n)
    );
    if (!text) throw new Error(`${name}에서 글을 읽지 못했습니다.`);
    return { kind: "text", text };
  }

  if (lower.endsWith(".hwp")) {
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    if (head[0] === 0x50 && head[1] === 0x4b) {
      const text = await extractZipTexts(
        file,
        (n) => /Contents\/section\d+\.xml$/i.test(n)
      );
      if (text) return { kind: "text", text };
    }
    throw new Error(
      `${name}은 예전 한글(.hwp) 형식입니다. 한글에서 .hwpx 또는 PDF로 저장한 뒤 다시 넣어 주세요.`
    );
  }

  if (lower.endsWith(".pptx")) {
    const text = await extractZipTexts(file, (n) => /ppt\/slides\/slide\d+\.xml$/i.test(n));
    if (!text) throw new Error(`${name}에서 글을 읽지 못했습니다.`);
    return { kind: "text", text };
  }

  if (lower.endsWith(".xlsx")) {
    const text = await extractZipTexts(file, (n) => /xl\/sharedStrings\.xml$/i.test(n));
    if (!text) throw new Error(`${name}에서 글을 읽지 못했습니다.`);
    return { kind: "text", text };
  }

  if (lower.endsWith(".doc")) {
    throw new Error(
      `${name}은 예전 워드(.doc) 형식입니다. .docx 또는 PDF로 저장한 뒤 다시 넣어 주세요.`
    );
  }

  throw new Error(
    `${name}은 이 화면에서 열 수 없습니다. PDF, 한글(hwpx), 워드(docx), 텍스트, 이미지로 넣어 주세요.`
  );
}

/** 모니터 촬영본 등 큰 이미지는 리사이즈 후 jpeg로 정규화 (API 패턴 오류·용량 방지) */
function fileToResizedDataUrl(file: File, mime: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("파일 읽기 실패"));
    reader.onload = () => {
      const raw = String(reader.result || "");
      const img = new Image();
      img.onerror = () => reject(new Error("이미지 디코딩 실패"));
      img.onload = () => {
        try {
          const maxSide = 1600;
          let { width, height } = img;
          if (width < 1 || height < 1) {
            reject(new Error("이미지 크기를 읽을 수 없습니다"));
            return;
          }
          if (width > maxSide || height > maxSide) {
            const scale = maxSide / Math.max(width, height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("캔버스 초기화 실패"));
            return;
          }
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          // Claude/OpenAI 호환을 위해 jpeg 우선
          const outMime =
            mime === "image/png" || mime === "image/webp" || mime === "image/gif"
              ? mime
              : "image/jpeg";
          const quality = outMime === "image/jpeg" ? 0.85 : undefined;
          const dataUrl = canvas.toDataURL(outMime, quality);
          const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(
            dataUrl.replace(/\s+/g, "")
          );
          if (!m) {
            reject(new Error("이미지 인코딩 실패"));
            return;
          }
          resolve(`data:${m[1]};base64,${m[2]}`);
        } catch (e: any) {
          reject(new Error(e?.message || "이미지 처리 실패"));
        }
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

async function extractPdf(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.mjs`;

  const buf = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  const parts: string[] = [];
  const maxPages = Math.min(doc.numPages, 30);
  for (let i = 1; i <= maxPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items
      .map((it: any) => (typeof it.str === "string" ? it.str : ""))
      .join(" ");
    parts.push(text);
  }
  const joined = parts.join("\n\n").replace(/[ \t]+\n/g, "\n").trim();
  if (!joined) {
    throw new Error(
      "PDF에서 텍스트를 추출하지 못했습니다. 스캔본이면 이미지로 업로드하고 비전 지원 모델(GPT-4o, Claude, Gemini 등)을 사용하세요."
    );
  }
  return joined;
}

/** 본문에 실수로 붙은 base64 잔여물 제거 */
export function scrubBase64FromText(raw: string): string {
  return raw
    .replace(/\[\[IMAGE_ATTACHMENT:[^\]]*\]\]\s*/g, "")
    .replace(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=\s]+/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
