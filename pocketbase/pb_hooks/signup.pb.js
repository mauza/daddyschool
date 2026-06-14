/// <reference path="../pb_data/types.d.ts" />

// Self-signup enrollment.
//
// Students register themselves (the `users` create rule is open). This hook is the
// real access gate: it requires a valid school join code, sets the student's
// `school` from it, and forces role=student — ignoring any client-supplied role or
// school. No valid code => the signup is rejected.
//
// Superuser-authenticated creates (the admin UI, or future teacher provisioning)
// bypass enrollment so you can create accounts directly.
onRecordCreateRequest((e) => {
  if (e.hasSuperuserAuth()) {
    e.next();
    return;
  }

  const info = e.requestInfo();
  const raw = info.body ? info.body["join_code"] : "";
  const code = raw ? String(raw).trim() : "";
  if (!code) {
    throw new BadRequestError("A school join code is required to sign up.");
  }

  let school;
  try {
    school = e.app.findFirstRecordByFilter(
      "schools",
      "join_code = {:code} && active = true",
      { code: code }
    );
  } catch (err) {
    school = null;
  }
  if (!school) {
    throw new BadRequestError("Invalid or inactive school join code.");
  }

  // Enforce enrollment + role server-side.
  e.record.set("school", school.id);
  e.record.set("role", "student");

  e.next();
}, "users");

// Prevent a student from changing their own role or school via the API.
// Superusers (admin) may change anything.
onRecordUpdateRequest((e) => {
  if (e.hasSuperuserAuth()) {
    e.next();
    return;
  }

  const stored = e.app.findRecordById("users", e.record.id);
  e.record.set("role", stored.get("role"));
  e.record.set("school", stored.get("school"));

  e.next();
}, "users");
