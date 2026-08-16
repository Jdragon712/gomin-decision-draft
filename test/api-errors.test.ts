import assert from "assert";
import {
  isQuotaOrLimit,
  parseAffordableTokens,
  providerLabel,
  translateApiError,
} from "../lib/api-errors";

function testQuotaEnglishBecomesKorean() {
  const raw =
    "You exceeded your current quota, please check your plan and billing details.";
  const msg = translateApiError(raw);
  assert.ok(/사용량|한도|결제/.test(msg), msg);
  assert.ok(!/exceeded your current quota/i.test(msg), msg);
  assert.equal(isQuotaOrLimit(raw), true);
}

function testResourceExhausted() {
  assert.equal(isQuotaOrLimit("RESOURCE_EXHAUSTED"), true);
  assert.match(
    translateApiError("Resource has been exhausted (e.g. check quota)."),
    /사용량|한도|결제/
  );
}

function testUnknownKept() {
  assert.equal(translateApiError("알 수 없는 오류"), "알 수 없는 오류");
}

function testInvalidKeyMessage() {
  assert.match(
    translateApiError("API key not valid. Please pass a valid API key."),
    /열쇠가 올바르지 않습니다/
  );
}

function testProviderLabel() {
  assert.equal(providerLabel("openai"), "챗GPT");
  assert.equal(providerLabel("gemini"), "제미나이");
}

function testGeminiFreeTierMessage() {
  const raw =
    "Quota exceeded for metric: generate_content_free_tier_requests, limit: 0, model: gemini-2.5-pro";
  assert.match(translateApiError(raw), /제미나이 무료 한도|앱 구독/);
}

function testGrokHighDemand() {
  const raw =
    "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.";
  assert.match(translateApiError(raw), /붐비|잠시 후/);
  assert.equal(isQuotaOrLimit(raw), true);
}

function testOpenRouterAfford() {
  const raw =
    "This request requires more credits, or fewer max_tokens. You requested up to 8192 tokens, but can only afford 2666.";
  assert.equal(parseAffordableTokens(raw), 2666);
  assert.match(translateApiError(raw), /오픈라우터 잔액|크레딧/);
  assert.equal(isQuotaOrLimit(raw), true);
}

function testHostTimeoutMessage() {
  const msg = translateApiError("FUNCTION_INVOCATION_TIMEOUT");
  assert.match(msg, /오래 걸려|끊겼/);
  assert.match(translateApiError("응답이 중간에 끊겼습니다."), /끊겼/);
}

function testXaiCreditsMessage() {
  const raw =
    "Your newly created team doesn't have any credits or licenses yet. You can purchase those on https://console.x.ai/team/example.";
  const msg = translateApiError(raw);
  assert.match(msg, /크레딧/);
  assert.match(msg, /그록 앱 구독/);
  assert.equal(isQuotaOrLimit(raw), true);
}

testQuotaEnglishBecomesKorean();
testResourceExhausted();
testUnknownKept();
testInvalidKeyMessage();
testProviderLabel();
testGeminiFreeTierMessage();
testGrokHighDemand();
testOpenRouterAfford();
testHostTimeoutMessage();
testXaiCreditsMessage();
console.log("api-errors.test.ts ok");
