/// <reference path="../pb_data/types.d.ts" />

// School enrollment codes are private and system-generated.
//
//  - On create (admin UI or schoolctl), any missing join_code/teacher_code is
//    filled with a fresh, unique, human-readable code. Clients cannot choose
//    codes; the fields are hidden, so they are never returned by the normal API.
//  - GET /api/school-codes returns the codes, but only to an admin (or
//    superuser). This is the only way the web app can read them.
//
// schoolctl reads codes directly as the superuser (see `schoolctl codes`).

// Helpers are defined inside each handler — hook handlers run isolated from the
// file's top-level scope (a top-level helper is "not defined" at runtime).

onRecordCreateRequest((e) => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous 0/O/1/I
  const gen = () =>
    $security.randomStringWithAlphabet(4, alphabet) + "-" + $security.randomStringWithAlphabet(4, alphabet);
  const unique = (field) => {
    for (let i = 0; i < 20; i++) {
      const code = gen();
      try {
        e.app.findFirstRecordByFilter("schools", field + " = {:c}", { c: code });
      } catch (_) {
        return code; // not found -> unique
      }
    }
    throw new BadRequestError("Could not generate a unique enrollment code; please retry.");
  };

  if (!e.record.get("join_code")) {
    e.record.set("join_code", unique("join_code"));
  }
  if (!e.record.get("teacher_code")) {
    e.record.set("teacher_code", unique("teacher_code"));
  }

  e.next();
}, "schools");

// Admin-only: expose the otherwise-hidden enrollment codes to the admin portal.
routerAdd("GET", "/api/school-codes", (e) => {
  const isAdmin = e.auth && e.auth.get("role") === "admin";
  if (!isAdmin && !e.hasSuperuserAuth()) {
    throw new ForbiddenError("Admins only.");
  }
  const schools = e.app.findRecordsByFilter("schools", "id != ''", "name", 100000, 0);
  const out = schools.map((s) => ({
    id: s.id,
    name: s.get("name"),
    join_code: s.get("join_code"),
    teacher_code: s.get("teacher_code"),
    active: s.get("active"),
  }));
  return e.json(200, out);
}, $apis.requireAuth());
