/// <reference path="../pb_data/types.d.ts" />

// Make school enrollment codes private. join_code/teacher_code become hidden
// fields so they are never serialized to normal (student/teacher/admin) API
// responses — they are readable only by the superuser (schoolctl) and through
// the admin-only /api/school-codes route (see pb_hooks/schools.pb.js).
//
// Codes are now generated server-side on creation, so any codes previously
// committed to content YAML (and thus to git history) are rotated here to fresh
// random values, retiring the leaked ones. Existing enrolled users are
// unaffected — a code only gates *new* signups.
migrate((app) => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous 0/O/1/I
  const gen = () =>
    $security.randomStringWithAlphabet(4, alphabet) + "-" + $security.randomStringWithAlphabet(4, alphabet);
  const unique = (field) => {
    for (let i = 0; i < 20; i++) {
      const code = gen();
      try {
        app.findFirstRecordByFilter("schools", field + " = {:c}", { c: code });
      } catch (_) {
        return code; // not found -> unique
      }
    }
    throw new Error("could not generate a unique " + field);
  };

  const schools = app.findCollectionByNameOrId("schools");
  schools.fields.getByName("join_code").hidden = true;
  schools.fields.getByName("teacher_code").hidden = true;
  app.save(schools);

  // Rotate codes for every existing school, retiring any value that leaked via YAML.
  const existing = app.findRecordsByFilter("schools", "id != ''", "", 100000, 0);
  for (const s of existing) {
    s.set("join_code", unique("join_code"));
    s.set("teacher_code", unique("teacher_code"));
    app.save(s);
  }
}, (app) => {
  const schools = app.findCollectionByNameOrId("schools");
  schools.fields.getByName("join_code").hidden = false;
  schools.fields.getByName("teacher_code").hidden = false;
  app.save(schools);
});
