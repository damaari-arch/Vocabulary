export function normalizeWord(value = "") {
  return String(value).trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
}

export function makeId() {
  return globalThis.crypto?.randomUUID?.() || `word-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function asList(value) {
  if (Array.isArray(value)) return value.map(String).map((item) => item.trim()).filter(Boolean);
  return String(value || "").split(/[,;|]/).map((item) => item.trim()).filter(Boolean);
}

export function makeBusinessExample(word, definition) {
  const cleanWord = String(word || "").trim();
  const cleanDefinition = String(definition || "").trim().replace(/[.;]+$/, "");
  if (!cleanWord || !cleanDefinition) return "";
  return `During the planning meeting, the team discussed “${cleanWord}” in the sense of ${cleanDefinition}.`;
}

export function mergeUniqueCards(existing, incoming) {
  const seen = new Map(existing.map((card) => [normalizeWord(card.word), card]));
  const added = [];
  const skipped = [];
  for (const raw of incoming) {
    const word = String(raw.word || "").trim();
    const key = normalizeWord(word);
    if (!key || seen.has(key)) {
      if (word) skipped.push(word);
      continue;
    }
    const now = new Date().toISOString();
    const card = {
      id: raw.id || makeId(), word, definition: String(raw.definition || "").trim(),
      partOfSpeech: String(raw.partOfSpeech || raw.pos || "").trim(),
      generalExample: String(raw.generalExample || raw.example || "").trim(),
      businessExample: String(raw.businessExample || makeBusinessExample(word, raw.definition)).trim(),
      synonyms: asList(raw.synonyms), antonyms: asList(raw.antonyms),
      stage: Number(raw.stage || 0), dueAt: raw.dueAt || now,
      createdAt: raw.createdAt || now, updatedAt: now,
      lastReviewedAt: raw.lastReviewedAt || null, lapses: Number(raw.lapses || 0),
    };
    seen.set(key, card);
    added.push(card);
  }
  return { added, skipped };
}

export function scheduleReview(card, rating, now = new Date()) {
  const next = { ...card };
  const currentStage = Number(card.stage || 0);
  const intervals = [1, 3, 7, 14, 30, 60, 120, 240];
  let due = new Date(now);
  if (rating === "again") {
    next.stage = Math.max(0, currentStage - 1);
    next.lapses = Number(card.lapses || 0) + 1;
    due.setMinutes(due.getMinutes() + 10);
  } else if (rating === "easy") {
    next.stage = Math.min(intervals.length - 1, currentStage + 2);
    due.setDate(due.getDate() + intervals[next.stage] * 2);
  } else {
    next.stage = Math.min(intervals.length - 1, currentStage + 1);
    due.setDate(due.getDate() + intervals[next.stage]);
  }
  next.dueAt = due.toISOString();
  next.lastReviewedAt = now.toISOString();
  next.updatedAt = now.toISOString();
  return next;
}

export function buildSession(cards, size = 25, now = new Date()) {
  const due = cards.filter((card) => !card.dueAt || new Date(card.dueAt) <= now);
  const ordered = due.sort((a, b) => new Date(a.dueAt || 0) - new Date(b.dueAt || 0));
  return ordered.slice(0, size);
}

export function parsePastedWords(text) {
  return String(text || "").split(/[\n,;\t]+/).map((word) => word.trim()).filter(Boolean).map((word) => ({ word }));
}

export function calculateProgress(cards, reviews, now = new Date()) {
  const due = cards.filter((card) => !card.dueAt || new Date(card.dueAt) <= now).length;
  const mastered = cards.filter((card) => Number(card.stage || 0) >= 5).length;
  const days = new Set(reviews.map((review) => String(review.reviewedAt || "").slice(0, 10)).filter(Boolean));
  let streak = 0;
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  while (days.has(cursor.toISOString().slice(0, 10))) { streak += 1; cursor.setDate(cursor.getDate() - 1); }
  return { total: cards.length, due, mastered, streak };
}

export function escapeCsv(value) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
