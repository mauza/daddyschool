/// <reference path="../pb_data/types.d.ts" />

// Server-side quiz grading.
//
// When a student creates a quiz_attempts record with their answers, this hook
// scores it against the HIDDEN correct_answer key (read here via direct DB access,
// which bypasses API field-hiding) and writes score/max_score/passed plus a
// per-question result map. The student's request never carries the answer key, and
// the stored result only exposes correctness + explanation, never the key itself.
//
// On a pass, if the quiz links a lesson, that lesson is marked complete.
//
// NOTE: PocketBase executes each hook handler in isolation from the file's
// top-level scope, so all helpers are defined inside the handler.
onRecordCreateRequest((e) => {
  const attempt = e.record;
  const quizId = attempt.get("quiz");
  if (!quizId) {
    e.next();
    return;
  }

  // PocketBase's JSVM returns JSON fields as raw bytes (types.JSONRaw), surfaced as
  // an array of char codes. Decode to the real parsed value.
  const decodeJSON = (v) => {
    if (v === undefined || v === null) return null;
    if (typeof v === "string") {
      try { return JSON.parse(v); } catch (e) { return v; }
    }
    if (Array.isArray(v)) {
      let s = "";
      for (let i = 0; i < v.length; i++) {
        if (typeof v[i] !== "number") return v; // already a parsed array
        s += String.fromCharCode(v[i]);
      }
      try { return JSON.parse(s); } catch (e) { return v; }
    }
    return v; // already an object
  };

  const normalize = (v) => {
    if (v === true) return "true";
    if (v === false) return "false";
    return String(v === undefined || v === null ? "" : v).trim().toLowerCase();
  };

  const gradeOne = (type, given, correct) => {
    if (given === undefined || given === null) return false;
    if (type === "multiple_choice" || type === "true_false") {
      const c = Array.isArray(correct) ? correct[0] : correct;
      return normalize(given) === normalize(c);
    }
    if (type === "short_answer") {
      const accepted = Array.isArray(correct) ? correct : [correct];
      return accepted.some((a) => normalize(a) === normalize(given));
    }
    if (type === "multi_select") {
      const g = (Array.isArray(given) ? given : [given]).map(normalize).sort();
      const c = (Array.isArray(correct) ? correct : [correct]).map(normalize).sort();
      return g.length === c.length && g.every((v, i) => v === c[i]);
    }
    return false;
  };

  const quiz = e.app.findRecordById("quizzes", quizId);
  const questions = e.app.findRecordsByFilter(
    "questions",
    "quiz = {:q}",
    "sort",
    500,
    0,
    { q: quizId }
  );

  // Student answers, keyed by question `key`.
  const answers = decodeJSON(attempt.get("answers")) || {};

  let score = 0;
  let max = 0;
  const results = {};
  for (const q of questions) {
    const pts = q.getFloat("points") || 1;
    max += pts;
    const key = q.get("key");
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

  e.next(); // persist the attempt with the computed grade

  // On a pass, mark the linked lesson complete (upsert one row per student+lesson).
  if (passed && quiz.get("lesson")) {
    const studentId = attempt.get("student");
    const lessonId = quiz.get("lesson");
    let lp = null;
    try {
      lp = e.app.findFirstRecordByFilter(
        "lesson_progress",
        "student = {:s} && lesson = {:l}",
        { s: studentId, l: lessonId }
      );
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
