/// <reference path="../pb_data/types.d.ts" />

// Submission update guard.
//
// Students may edit their OWN submission (content/attachments) while it is not yet
// graded — but they must not be able to grade themselves or edit after grading.
// This hook, for non-staff requests, blocks edits to graded submissions and forces
// grade/feedback/status back to safe values. Staff (teacher/admin) and superusers
// pass through so they can grade.
onRecordUpdateRequest((e) => {
  if (e.hasSuperuserAuth()) {
    e.next();
    return;
  }
  const auth = e.requestInfo().auth;
  const role = auth ? auth.get("role") : "";
  if (role === "admin" || role === "teacher") {
    e.next();
    return;
  }

  const stored = e.app.findRecordById("submissions", e.record.id);
  if (stored.get("status") === "graded") {
    throw new BadRequestError("This assignment has already been graded and can't be changed.");
  }
  // A student can change content/attachments, but never the grade fields.
  e.record.set("grade", stored.get("grade"));
  e.record.set("feedback", stored.get("feedback"));
  e.record.set("status", "submitted");

  e.next();
}, "submissions");
