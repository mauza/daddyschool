/// <reference path="../pb_data/types.d.ts" />

// Audit fixes:
//  - submissions: students may update their OWN submission (paired with the
//    submissions hook that blocks self-grading / editing after grading), the
//    attachments file field is protected (needs a file token to download), and a
//    unique (student, assignment) index prevents duplicate submissions.
//  - lessons.body / assignments.instructions change from `editor` (rich-text HTML)
//    to `text`, since the content is authored as Markdown and rendered as Markdown.
//    The field id is preserved so existing values are kept.
migrate((app) => {
  const sub = app.findCollectionByNameOrId("submissions");
  const att = sub.fields.getByName("attachments");
  att.protected = true;
  sub.updateRule =
    '@request.auth.role = "admin" || (@request.auth.role = "teacher" && student.school = @request.auth.school) || student = @request.auth.id';
  sub.indexes = sub.indexes.concat([
    "CREATE UNIQUE INDEX `idx_submissions_student_assignment` ON `submissions` (`student`, `assignment`)",
  ]);
  app.save(sub);

  // editor -> text. PocketBase can't change a field's type in place, so we
  // drop and recreate it. These fields hold IaC content (Markdown), which
  // `schoolctl apply` repopulates immediately after deploy — no student data here.
  const retype = (collName, fieldName, Field) => {
    const c = app.findCollectionByNameOrId(collName);
    c.fields.removeByName(fieldName);
    c.fields.add(new Field({ name: fieldName, required: false }));
    app.save(c);
  };
  retype("lessons", "body", TextField);
  retype("assignments", "instructions", TextField);
}, (app) => {
  const sub = app.findCollectionByNameOrId("submissions");
  const att = sub.fields.getByName("attachments");
  att.protected = false;
  sub.updateRule = null;
  sub.indexes = sub.indexes.filter((x) => x.indexOf("idx_submissions_student_assignment") === -1);
  app.save(sub);

  const retypeBack = (collName, fieldName) => {
    const c = app.findCollectionByNameOrId(collName);
    c.fields.removeByName(fieldName);
    c.fields.add(new EditorField({ name: fieldName, required: false }));
    app.save(c);
  };
  retypeBack("lessons", "body");
  retypeBack("assignments", "instructions");
});
