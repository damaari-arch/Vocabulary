import { db } from "./db.js";
import { normalizeWord, mergeUniqueCards, scheduleReview, buildSession, parsePastedWords, calculateProgress, escapeCsv, makeId, asList, makeBusinessExample } from "./logic.js";

const state = { cards: [], tombstones: [], reviews: [], session: [], index: 0, reverse: false, answerRevealed: true, supabase: null, user: null };
const DEFAULT_SYNC_CONFIG = {
  url: "https://ixcwfdxjbaipiijjfzrv.supabase.co",
  key: "sb_publishable_Iv7dun22Hk49oHN-y9Nqng_2WtE4LxR"
};
const el = (id) => document.getElementById(id);

async function refreshState() {
  const storedCards = await db.all("cards");
  state.cards = storedCards.filter((card) => !card.deletedAt);
  state.tombstones = storedCards.filter((card) => card.deletedAt);
  state.reviews = await db.all("reviews");
}

function toast(message) {
  const node = el("toast"); node.textContent = message; node.classList.add("show");
  clearTimeout(toast.timer); toast.timer = setTimeout(() => node.classList.remove("show"), 2600);
}

function route(name) {
  document.querySelectorAll(".view").forEach((view) => view.classList.toggle("active", view.id === `${name}-view`));
  document.querySelectorAll("[data-route]").forEach((button) => button.classList.toggle("active", button.dataset.route === name));
  if (name === "library") renderLibrary();
  if (name === "progress") renderProgress();
  document.querySelector("main").focus({ preventScroll: true });
  history.replaceState(null, "", `#${name}`);
}

function currentCard() { return state.session[state.index] || null; }

function displayInterval(card, rating) {
  if (!card) return "";
  const scheduled = scheduleReview(card, rating, new Date());
  const hours = Math.round((new Date(scheduled.dueAt) - Date.now()) / 36e5);
  return hours < 24 ? `${Math.max(10, hours * 60)} min` : `${Math.round(hours / 24)} days`;
}

function renderCard() {
  const card = currentCard();
  el("card-counter").textContent = card ? `${String(state.index + 1).padStart(2, "0")}/${String(state.session.length).padStart(2, "0")}` : "00/00";
  el("rating-controls").classList.toggle("hidden", !card || (state.reverse && !state.answerRevealed));
  el("enrich-button").classList.add("hidden");
  if (!card) {
    el("front-label").textContent = "READY"; el("card-word").textContent = state.cards.length ? "No cards are due" : "Your first card is waiting";
    el("card-pos").textContent = state.cards.length ? "Start a new session later or add more words." : "Import your vocabulary to begin.";
    el("card-definition").textContent = state.cards.length ? "You have completed the current review queue." : "Your cards stay on this device unless you turn on Supabase sync.";
    el("card-general-example").textContent = state.cards.length ? "Nice work." : "Import the supplied Excel file from the Import tab.";
    el("card-business-example").textContent = "Business examples can be edited in the library.";
    el("card-synonyms").textContent = "—"; el("card-antonyms").textContent = "—"; return;
  }
  const isReverseQuestion = state.reverse && !state.answerRevealed;
  el("front-label").textContent = isReverseQuestion ? "DEFINITION" : "WORD";
  el("card-word").textContent = isReverseQuestion ? "Which word is this?" : card.word;
  el("card-pos").textContent = card.partOfSpeech || (isReverseQuestion ? "Recall the word, then reveal it." : "Part of speech not added yet");
  el("reverse-prompt").textContent = card.definition || "No definition yet.";
  el("reverse-prompt").classList.toggle("hidden", !isReverseQuestion);
  el("answer-content").classList.toggle("hidden", isReverseQuestion);
  el("reveal-button").classList.toggle("hidden", !isReverseQuestion);
  el("speak-button").classList.toggle("hidden", isReverseQuestion);
  el("card-definition").textContent = card.definition || "No definition yet.";
  el("card-general-example").textContent = card.generalExample || "No general example yet.";
  el("card-business-example").textContent = card.businessExample || "No business example yet.";
  el("card-synonyms").textContent = card.synonyms?.join(" · ") || "—";
  el("card-antonyms").textContent = card.antonyms?.join(" · ") || "—";
  el("enrich-button").classList.toggle("hidden", Boolean(card.partOfSpeech && card.synonyms?.length));
  document.querySelectorAll(".rating").forEach((button) => button.querySelector("small").textContent = displayInterval(card, button.dataset.rating));
  if (!state.reverse) speak(card.word);
}

function startSession() { state.session = buildSession([...state.cards]); state.index = 0; state.answerRevealed = !state.reverse; renderCard(); }

function speak(word) {
  if (!word || !window.speechSynthesis) return;
  speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(word); utterance.lang = "en-US"; utterance.rate = 1;
  const voice = speechSynthesis.getVoices().find((item) => item.lang === "en-US") || speechSynthesis.getVoices().find((item) => item.lang.startsWith("en"));
  if (voice) utterance.voice = voice; speechSynthesis.speak(utterance);
}

async function rateCurrent(rating) {
  const card = currentCard(); if (!card) return;
  const updated = scheduleReview(card, rating); await db.put("cards", updated);
  const review = { id: makeId(), cardId: card.id, rating, reviewedAt: updated.lastReviewedAt };
  await db.put("reviews", review);
  const sourceIndex = state.cards.findIndex((item) => item.id === card.id); if (sourceIndex >= 0) state.cards[sourceIndex] = updated;
  state.reviews.push(review);
  state.index += 1; state.answerRevealed = !state.reverse; renderCard();
}

async function enrichCard(card) {
  const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(card.word)}`);
  if (!response.ok) throw new Error("No dictionary entry was found.");
  const entries = await response.json(); const meanings = entries.flatMap((entry) => entry.meanings || []); const first = meanings[0];
  const definitions = meanings.flatMap((meaning) => meaning.definitions || []); const firstDefinition = definitions[0] || {};
  const definition = card.definition || firstDefinition.definition || "";
  const updated = { ...card, partOfSpeech: card.partOfSpeech || first?.partOfSpeech || "", definition, generalExample: card.generalExample || firstDefinition.example || "", businessExample: card.businessExample || makeBusinessExample(card.word, definition), synonyms: card.synonyms?.length ? card.synonyms : [...new Set(meanings.flatMap((meaning) => meaning.synonyms || []))].slice(0, 8), antonyms: card.antonyms?.length ? card.antonyms : [...new Set(meanings.flatMap((meaning) => meaning.antonyms || []))].slice(0, 8), updatedAt: new Date().toISOString() };
  await db.put("cards", updated); const index = state.cards.findIndex((item) => item.id === card.id); if (index >= 0) state.cards[index] = updated;
  const sessionIndex = state.session.findIndex((item) => item.id === card.id); if (sessionIndex >= 0) state.session[sessionIndex] = updated;
  renderCard(); return updated;
}

async function addCards(incoming, enrichFirst = false) {
  const { added, skipped } = mergeUniqueCards(state.cards, incoming); await db.bulkPut("cards", added); state.cards.push(...added);
  if (enrichFirst && added[0]) { try { await enrichCard(added[0]); } catch { /* editable fallback remains */ } }
  startSession(); return { added: added.length, skipped: skipped.length };
}

async function enrichMissingCards() {
  const candidates = state.cards.filter((card) => !card.partOfSpeech || !card.synonyms?.length || !card.antonyms?.length);
  if (!candidates.length) return { completed: 0, failed: 0 };
  let completed = 0; let failed = 0; const status = el("import-result");
  for (let index = 0; index < candidates.length; index += 3) {
    const batch = candidates.slice(index, index + 3);
    const results = await Promise.allSettled(batch.map((card) => enrichCard(card)));
    completed += results.filter((result) => result.status === "fulfilled").length;
    failed += results.filter((result) => result.status === "rejected").length;
    status.textContent = `Enriched ${completed} of ${candidates.length}; ${failed} had no dictionary result.`;
  }
  return { completed, failed };
}

function columnValue(row, names) {
  const entries = Object.entries(row); for (const name of names) { const found = entries.find(([key]) => normalizeWord(key).replaceAll("_", " ") === name); if (found) return found[1]; } return "";
}

function rowsToCards(rows) {
  return rows.map((row) => ({ word: columnValue(row, ["word", "words", "vocabulary"]) || Object.values(row)[0], definition: columnValue(row, ["definition", "meaning"]), partOfSpeech: columnValue(row, ["pos", "part of speech", "partofspeech"]), generalExample: columnValue(row, ["example", "general example", "sentence"]), businessExample: columnValue(row, ["business example", "professional example"]), synonyms: columnValue(row, ["synonyms", "synonym"]), antonyms: columnValue(row, ["antonyms", "antonym"]) })).filter((card) => String(card.word || "").trim());
}

async function importFile(file) {
  const extension = file.name.split(".").pop().toLowerCase();
  if (extension === "json") {
    const data = JSON.parse(await file.text()); const cards = Array.isArray(data) ? data : data.cards || [];
    if (data.reviews?.length) await db.bulkPut("reviews", data.reviews);
    return addCards(cards);
  }
  if (["xlsx", "xls"].includes(extension)) {
    if (!window.XLSX) throw new Error("Excel reader is unavailable. Connect once or use CSV.");
    const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const cards = workbook.SheetNames.flatMap((name) => {
      const raw = XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, defval: "" });
      const headerIndex = raw.findIndex((row) => row.some((cell) => ["word", "words", "vocabulary"].includes(normalizeWord(cell))));
      if (headerIndex < 0) return raw.flat().filter(Boolean).map((word) => ({ word }));
      const headers = raw[headerIndex];
      return rowsToCards(raw.slice(headerIndex + 1).map((values) => Object.fromEntries(headers.map((header, i) => [header, values[i]]))));
    });
    return addCards(cards);
  }
  const text = await file.text();
  if (extension === "csv" && window.XLSX) { const workbook = XLSX.read(text, { type: "string" }); return addCards(rowsToCards(XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: "" }))); }
  return addCards(parsePastedWords(text));
}

function renderLibrary() {
  const query = normalizeWord(el("library-search").value); const list = el("library-list");
  const cards = [...state.cards].filter((card) => !query || normalizeWord(`${card.word} ${card.definition}`).includes(query)).sort((a, b) => a.word.localeCompare(b.word));
  list.replaceChildren();
  if (!cards.length) { const empty = document.createElement("div"); empty.className = "empty-state"; empty.textContent = state.cards.length ? "No matching words." : "Import words to build your library."; list.append(empty); return; }
  const fragment = document.createDocumentFragment();
  cards.forEach((card) => { const button = document.createElement("button"); button.className = "library-item"; button.dataset.id = card.id; const strong = document.createElement("strong"); strong.textContent = card.word; const small = document.createElement("small"); small.textContent = card.partOfSpeech; const p = document.createElement("p"); p.textContent = card.definition || "No definition yet"; button.append(strong, small, p); fragment.append(button); });
  list.append(fragment);
}

function openEditor(id) {
  const card = state.cards.find((item) => item.id === id); if (!card) return;
  el("edit-id").value = card.id; el("edit-word").value = card.word; el("edit-pos").value = card.partOfSpeech || ""; el("edit-definition").value = card.definition || ""; el("edit-general").value = card.generalExample || ""; el("edit-business").value = card.businessExample || ""; el("edit-synonyms").value = card.synonyms?.join(", ") || ""; el("edit-antonyms").value = card.antonyms?.join(", ") || ""; el("edit-dialog").showModal();
}

async function saveEditor() {
  const id = el("edit-id").value; const current = state.cards.find((card) => card.id === id); if (!current) return;
  const updated = { ...current, word: el("edit-word").value.trim(), partOfSpeech: el("edit-pos").value.trim(), definition: el("edit-definition").value.trim(), generalExample: el("edit-general").value.trim(), businessExample: el("edit-business").value.trim(), synonyms: asList(el("edit-synonyms").value), antonyms: asList(el("edit-antonyms").value), updatedAt: new Date().toISOString() };
  await db.put("cards", updated); state.cards[state.cards.findIndex((card) => card.id === id)] = updated; renderLibrary(); toast("Card saved");
}

function renderProgress() {
  const metrics = calculateProgress(state.cards, state.reviews); el("metric-total").textContent = metrics.total; el("metric-due").textContent = metrics.due; el("metric-mastered").textContent = metrics.mastered; el("metric-streak").textContent = metrics.streak;
  const days = []; for (let offset = 13; offset >= 0; offset -= 1) { const day = new Date(); day.setHours(0,0,0,0); day.setDate(day.getDate() - offset); const key = day.toISOString().slice(0,10); const count = state.reviews.filter((review) => String(review.reviewedAt).slice(0,10) === key).length; days.push({ day, count }); }
  const max = Math.max(1, ...days.map((item) => item.count)); const bars = el("activity-bars"); bars.replaceChildren(); days.forEach(({ day, count }) => { const node = document.createElement("div"); node.className = "activity-day"; node.title = `${count} review${count === 1 ? "" : "s"}`; const bar = document.createElement("i"); bar.style.height = `${Math.max(3, count / max * 110)}px`; const label = document.createElement("small"); label.textContent = day.toLocaleDateString(undefined, { weekday: "narrow" }); node.append(bar, label); bars.append(node); });
}

function download(name, contents, type) { const url = URL.createObjectURL(new Blob([contents], { type })); const anchor = document.createElement("a"); anchor.href = url; anchor.download = name; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }

function exportJson() { download(`vocabulary-backup-${new Date().toISOString().slice(0,10)}.json`, JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), cards: state.cards, reviews: state.reviews }, null, 2), "application/json"); }
function exportCsv() { const headers = ["Word","Part of speech","Definition","General example","Business example","Synonyms","Antonyms","Stage","Due at"]; const rows = state.cards.map((card) => [card.word,card.partOfSpeech,card.definition,card.generalExample,card.businessExample,card.synonyms?.join("; "),card.antonyms?.join("; "),card.stage,card.dueAt]); download(`vocabulary-${new Date().toISOString().slice(0,10)}.csv`, [headers,...rows].map((row) => row.map(escapeCsv).join(",")).join("\n"), "text/csv"); }

async function loadPrivateSeed() {
  if (state.cards.length || state.tombstones.length) return;
  try { const response = await fetch("./private-data/seed-vocabulary.json", { cache: "no-store" }); if (response.ok) { const cards = await response.json(); const result = await addCards(cards); toast(`${result.added} private seed words loaded`); } } catch { /* private seed is deliberately absent from public deployments */ }
}

// Always use the app’s configured private backend. Old device-specific overrides may be invalid.
function getSyncConfig() { return DEFAULT_SYNC_CONFIG; }
async function initSupabase() {
  const config = getSyncConfig(); if (!config.url || !config.key) return null;
  if (state.supabase) return state.supabase;
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm"); state.supabase = createClient(config.url, config.key);
  state.supabase.auth.onAuthStateChange((_event, session) => {
    state.user = session?.user || null;
    if (state.user?.email) el("auth-email").value = state.user.email;
    updateSyncLabel();
  });
  const { data, error } = await state.supabase.auth.getSession();
  if (error) throw error;
  state.user = data.session?.user || null;
  if (state.user?.email) el("auth-email").value = state.user.email;
  updateSyncLabel(); return state.supabase;
}
function updateSyncLabel(message) { el("sync-status").textContent = message || (state.user ? "Synced account" : "Local"); }

async function sendSignInCode() {
  const client = await initSupabase(); if (!client) throw new Error("Supabase is not configured.");
  const field = el("auth-email");
  const email = field.value.trim();
  if (!email || !field.checkValidity()) throw new Error("Enter your valid email address first.");
  const { error } = await client.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: new URL("./", window.location.href).href }
  });
  if (error) throw error;
  return "Check your email for the newest six-digit code, then enter it below.";
}

async function verifySignInCode() {
  const client = await initSupabase();
  if (!client) throw new Error("Supabase is not configured.");
  const field = el("auth-email");
  const email = field.value.trim();
  const token = el("auth-code").value.trim();
  if (!email || !field.checkValidity()) throw new Error("Enter your valid email address first.");
  if (!/^\d{6}$/.test(token)) throw new Error("Enter the six-digit code from your email.");
  const { data, error } = await client.auth.verifyOtp({ email, token, type: "email" });
  if (error) throw error;
  if (!data.session?.user) throw new Error("Sign-in did not complete. Request a new code.");
  state.user = data.session.user;
  el("auth-code").value = "";
  updateSyncLabel("Signed in");
  return data.session.user;
}

async function fetchAllRows(client, table, columns, orderColumn) {
  const rows = [];
  const pageSize = 500;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await client.from(table).select(columns).order(orderColumn).range(from, from + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

async function syncNow() {
  const client = await initSupabase(); const { data: sessionData } = await client.auth.getSession(); const user = sessionData.session?.user; if (!user) throw new Error("Sign in before syncing."); updateSyncLabel("Syncing…");
  const [remoteCards, remoteReviews] = await Promise.all([
    fetchAllRows(client, "vocabulary_cards", "payload,updated_at", "card_id"),
    fetchAllRows(client, "review_events", "payload,reviewed_at", "review_id")
  ]);
  const mergedCardMap = new Map([...state.cards, ...state.tombstones].map((card) => [card.id, card]));
  for (const row of remoteCards || []) { const local = mergedCardMap.get(row.payload.id); if (!local || new Date(row.payload.updatedAt || row.updated_at) > new Date(local.updatedAt || 0)) mergedCardMap.set(row.payload.id, row.payload); }
  const mergedReviewMap = new Map(state.reviews.map((review) => [review.id, review]));
  for (const row of remoteReviews || []) mergedReviewMap.set(row.payload.id, row.payload);
  const mergedCards = [...mergedCardMap.values()]; const mergedReviews = [...mergedReviewMap.values()];
  const cardRows = mergedCards.map((card) => ({ user_id: user.id, card_id: card.id, payload: card, updated_at: card.updatedAt || new Date().toISOString() }));
  const reviewRows = mergedReviews.map((review) => ({ user_id: user.id, review_id: review.id, payload: review, reviewed_at: review.reviewedAt }));
  if (cardRows.length) { const { error } = await client.from("vocabulary_cards").upsert(cardRows, { onConflict: "user_id,card_id" }); if (error) throw error; }
  if (reviewRows.length) { const { error } = await client.from("review_events").upsert(reviewRows, { onConflict: "user_id,review_id" }); if (error) throw error; }
  await db.bulkPut("cards", mergedCards); await db.bulkPut("reviews", mergedReviews); await refreshState(); startSession(); updateSyncLabel("Synced"); return "Sync complete.";
}

function bindEvents() {
  document.querySelectorAll("[data-route]").forEach((button) => button.addEventListener("click", () => route(button.dataset.route)));
  el("new-session").addEventListener("click", startSession); el("speak-button").addEventListener("click", () => speak(currentCard()?.word));
  el("reverse-toggle").addEventListener("click", () => { state.reverse = !state.reverse; state.answerRevealed = !state.reverse; el("reverse-toggle").textContent = `Reverse cards: ${state.reverse ? "On" : "Off"}`; el("reverse-toggle").setAttribute("aria-pressed", String(state.reverse)); renderCard(); });
  el("reveal-button").addEventListener("click", () => { state.answerRevealed = true; renderCard(); speak(currentCard()?.word); });
  el("enrich-button").addEventListener("click", async () => { try { await enrichCard(currentCard()); toast("Dictionary details added"); } catch (error) { toast(error.message); } });
  document.querySelectorAll(".rating").forEach((button) => button.addEventListener("click", () => rateCurrent(button.dataset.rating)));
  el("single-word-form").addEventListener("submit", async (event) => { event.preventDefault(); const result = await addCards([{ word: el("single-word").value }], true); el("import-result").textContent = `${result.added} added; ${result.skipped} duplicate skipped.`; event.target.reset(); });
  el("bulk-form").addEventListener("submit", async (event) => { event.preventDefault(); const result = await addCards(parsePastedWords(el("bulk-text").value)); el("import-result").textContent = `${result.added} added; ${result.skipped} duplicates skipped.`; event.target.reset(); });
  el("file-form").addEventListener("submit", async (event) => { event.preventDefault(); try { const result = await importFile(el("file-input").files[0]); el("import-result").textContent = `${result.added} added; ${result.skipped} duplicates skipped.`; event.target.reset(); } catch (error) { el("import-result").textContent = error.message; } });
  el("enrich-all").addEventListener("click", async () => { const button = el("enrich-all"); button.disabled = true; try { const result = await enrichMissingCards(); el("import-result").textContent = `Enrichment finished: ${result.completed} updated; ${result.failed} unavailable.`; } finally { button.disabled = false; } });
  el("library-search").addEventListener("input", renderLibrary); el("library-list").addEventListener("click", (event) => { const item = event.target.closest(".library-item"); if (item) openEditor(item.dataset.id); }); el("add-word-shortcut").addEventListener("click", () => route("import"));
  el("edit-form").addEventListener("submit", async (event) => { if (event.submitter?.value === "cancel") return; event.preventDefault(); await saveEditor(); el("edit-dialog").close(); });
  el("delete-card").addEventListener("click", async () => { const id = el("edit-id").value; if (!confirm("Delete this card?")) return; const card = state.cards.find((item) => item.id === id); if (!card) return; const now = new Date().toISOString(); const tombstone = { ...card, deletedAt: now, updatedAt: now }; await db.put("cards", tombstone); state.cards = state.cards.filter((item) => item.id !== id); state.tombstones.push(tombstone); el("edit-dialog").close(); renderLibrary(); startSession(); });
  el("export-json").addEventListener("click", exportJson); el("export-csv").addEventListener("click", exportCsv);
  el("help-button").addEventListener("click", () => el("help-dialog").showModal());
  el("help-close").addEventListener("click", () => el("help-dialog").close());
  el("settings-button").addEventListener("click", () => el("settings-dialog").showModal());
  el("settings-close").addEventListener("click", () => el("settings-dialog").close());
  el("settings-form").addEventListener("submit", (event) => event.preventDefault());
  el("sign-in").addEventListener("click", async () => {
    const button = el("sign-in"); button.disabled = true;
    try { el("settings-result").textContent = await sendSignInCode(); }
    catch (error) { el("settings-result").textContent = error.message; }
    finally { button.disabled = false; }
  });
  el("verify-code").addEventListener("click", async () => {
    const button = el("verify-code");
    button.disabled = true;
    el("sign-in").disabled = true;
    try {
      await verifySignInCode();
      el("settings-result").textContent = "Signed in. Loading vocabulary…";
      try { el("settings-result").textContent = await syncNow(); }
      catch (error) { updateSyncLabel("Sync error"); el("settings-result").textContent = "Signed in, but sync failed: " + error.message + ". Tap Sync now to retry."; }
    } catch (error) { el("settings-result").textContent = error.message || "Verification failed. Request a new code."; }
    finally { button.disabled = false; el("sign-in").disabled = false; }
  });
  el("auth-code").addEventListener("keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); el("verify-code").click(); }
  });
  el("sign-out").addEventListener("click", async () => { if (state.supabase) await state.supabase.auth.signOut(); state.user = null; updateSyncLabel(); el("settings-result").textContent = "Signed out."; });
  el("sync-now").addEventListener("click", async () => { try { el("settings-result").textContent = await syncNow(); } catch (error) { updateSyncLabel("Sync error"); el("settings-result").textContent = error.message; } });
}

async function init() {
  bindEvents(); await refreshState(); await loadPrivateSeed(); await refreshState(); startSession();
  // Supabase must process the email callback before routing replaces the URL fragment.
  const fragment = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  const callbackError = fragment.get("error_description") || query.get("error_description");
  const isAuthCallback = fragment.has("access_token") || fragment.has("error") || query.has("code") || query.has("error");
  if (isAuthCallback) {
    try {
      await initSupabase();
      el("settings-result").textContent = callbackError || (state.user ? await syncNow() : "Sign-in link expired or invalid. Request a new verification code.");
    } catch (error) { updateSyncLabel("Sync error"); el("settings-result").textContent = callbackError || error.message; }
    el("settings-dialog").showModal();
    // Remove auth callback parameters only after the SDK has processed them.
    history.replaceState(null, "", new URL("./", location.href).pathname);
  } else {
    initSupabase().then(async () => {
      if (state.user && !state.cards.length && !state.tombstones.length) {
        try { await syncNow(); } catch (error) { updateSyncLabel("Sync error"); el("settings-result").textContent = error.message; }
      }
    }).catch(() => updateSyncLabel("Local"));
  }
  const routeName = location.hash.slice(1); route(["study","import","library","progress"].includes(routeName) ? routeName : "study");
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("./sw.js").catch(() => {});
}

init();

