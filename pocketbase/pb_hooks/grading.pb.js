/// <reference path="../pb_data/types.d.ts" />

// Server-side quiz grading.
//
// A student submits a quiz_attempts record whose `answers` map is keyed by the
// question `key`s that were actually presented (the quiz may show a random subset
// of its pool per attempt). This hook grades ONLY the submitted questions against
// the HIDDEN correct_answer key (read via direct DB access), so the score/max_score
// reflect exactly what the student saw. On a pass, a linked lesson is completed.
//
// short_answer questions use fuzzy matching (Levenshtein ratio) so small typos in
// open-ended answers still count. Helpers are defined inside the handler because
// PocketBase runs each hook in isolation from the file scope.
onRecordCreateRequest((e) => {
  const attempt = e.record;
  const quizId = attempt.get("quiz");
  if (!quizId) {
    e.next();
    return;
  }

  const decodeJSON = (v) => {
    if (v === undefined || v === null) return null;
    if (typeof v === "string") {
      try { return JSON.parse(v); } catch (err) { return v; }
    }
    if (Array.isArray(v)) {
      let s = "";
      for (let i = 0; i < v.length; i++) {
        if (typeof v[i] !== "number") return v;
        s += String.fromCharCode(v[i]);
      }
      try { return JSON.parse(s); } catch (err) { return v; }
    }
    return v;
  };

  const normalize = (v) => {
    if (v === true) return "true";
    if (v === false) return "false";
    return String(v === undefined || v === null ? "" : v).trim().toLowerCase();
  };

  // Levenshtein edit distance.
  const lev = (a, b) => {
    const m = a.length, n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;
    let prev = [];
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      prev = cur;
    }
    return prev[n];
  };

  // Fuzzy match: exact after normalizing, or >=80% similar (tolerates ~1 typo per
  // 5 characters). Very short answers effectively require an exact match.
  const fuzzyEqual = (given, accepted) => {
    const g = normalize(given), a = normalize(accepted);
    if (!g || !a) return g === a;
    if (g === a) return true;
    const dist = lev(g, a);
    const sim = 1 - dist / Math.max(g.length, a.length);
    return sim >= 0.8;
  };

  const gradeOne = (type, given, correct) => {
    if (given === undefined || given === null) return false;
    if (type === "multiple_choice" || type === "true_false") {
      const c = Array.isArray(correct) ? correct[0] : correct;
      return normalize(given) === normalize(c);
    }
    if (type === "short_answer") {
      const accepted = Array.isArray(correct) ? correct : [correct];
      return accepted.some((a) => fuzzyEqual(given, a));
    }
    if (type === "multi_select") {
      const gg = (Array.isArray(given) ? given : [given]).map(normalize).sort();
      const cc = (Array.isArray(correct) ? correct : [correct]).map(normalize).sort();
      return gg.length === cc.length && gg.every((v, i) => v === cc[i]);
    }
    return false;
  };

  const quiz = e.app.findRecordById("quizzes", quizId);
  const pool = e.app.findRecordsByFilter("questions", "quiz = {:q}", "sort", 1000, 0, { q: quizId });
  const byKey = {};
  for (const q of pool) byKey[q.get("key")] = q;

  const answers = decodeJSON(attempt.get("answers")) || {};

  // Grade only the questions that were presented (the keys the student answered).
  let score = 0;
  let max = 0;
  const results = {};
  for (const key of Object.keys(answers)) {
    const q = byKey[key];
    if (!q) continue;
    const pts = q.getFloat("points") || 1;
    max += pts;
    const ok = gradeOne(q.get("type"), answers[key], decodeJSON(q.get("correct_answer")));
    if (ok) score += pts;
    results[key] = {
      correct: ok,
      points: ok ? pts : 0,
      max: pts,
      explanation: q.get("explanation") || "",
    };
  }

  const threshold = quiz.getFloat("pass_threshold") || 0;
  const pct = max > 0 ? (score / max) * 100 : 0;
  const passed = pct >= threshold;

  attempt.set("score", score);
  attempt.set("max_score", max);
  attempt.set("passed", passed);
  attempt.set("answers", { submitted: answers, results: results });
  if (!attempt.get("completed_at")) {
    attempt.set("completed_at", new Date().toISOString());
  }

  e.next();

  if (passed && quiz.get("lesson")) {
    const studentId = attempt.get("student");
    const lessonId = quiz.get("lesson");
    let lp = null;
    try {
      lp = e.app.findFirstRecordByFilter("lesson_progress", "student = {:s} && lesson = {:l}", { s: studentId, l: lessonId });
    } catch (err) {
      lp = null;
    }
    if (!lp) {
      lp = new Record(e.app.findCollectionByNameOrId("lesson_progress"));
      lp.set("student", studentId);
      lp.set("lesson", lessonId);
    }
    lp.set("status", "completed");
    lp.set("completed_at", new Date().toISOString());
    e.app.save(lp);
  }
}, "quiz_attempts");
