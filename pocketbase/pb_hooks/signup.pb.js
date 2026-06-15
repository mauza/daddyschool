/// <reference path="../pb_data/types.d.ts" />

// Self-signup enrollment by code.
//
// A user registers with a code. If it matches a school's join_code they enroll as
// a student; if it matches a school's teacher_code they enroll as a teacher. The
// code is the access gate — no valid code, no account. role/school/active are set
// server-side; any client-supplied values are ignored.
//
// Superuser-authenticated creates (admin UI / provisioning) bypass enrollment.
onRecordCreateRequest((e) => {
  if (e.hasSuperuserAuth()) {
    e.next();
    return;
  }

  const info = e.requestInfo();
  const raw = info.body ? info.body["join_code"] : "";
  const code = raw ? String(raw).trim() : "";
  if (!code) {
    throw new BadRequestError("A join code is required to sign up.");
  }

  const findSchool = (field) => {
    try {
      return e.app.findFirstRecordByFilter(
        "schools",
        field + " = {:code} && active = true",
        { code: code }
      );
    } catch (err) {
      return null;
    }
  };

  let role = "student";
  let school = findSchool("join_code");
  if (!school) {
    school = findSchool("teacher_code");
    role = "teacher";
  }
  if (!school) {
    throw new BadRequestError("Invalid or inactive join code.");
  }

  e.record.set("school", school.id);
  e.record.set("role", role);
  e.record.set("active", true);

  e.next();
}, "users");

// Guard self-service updates: a non-admin may not change their own role, school,
// or active flag. Admins (and superusers) may manage other users.
onRecordUpdateRequest((e) => {
  if (e.hasSuperuserAuth()) {
    e.next();
    return;
  }
  const auth = e.requestInfo().auth;
  if (auth && auth.get("role") === "admin") {
    e.next();
    return;
  }

  const stored = e.app.findRecordById("users", e.record.id);
  e.record.set("role", stored.get("role"));
  e.record.set("school", stored.get("school"));
  e.record.set("active", stored.get("active"));

  e.next();
}, "users");
