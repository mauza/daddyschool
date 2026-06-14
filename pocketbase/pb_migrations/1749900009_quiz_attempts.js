/// <reference path="../pb_data/types.d.ts" />

// quiz_attempts — runtime data. A student creates one with their answers; the
// grading hook (Phase 2) scores it server-side and sets score/max_score/passed.
// Multiple attempts allowed. Never touched by `schoolctl` (no `key`).
migrate((app) => {
  const quizzes = app.findCollectionByNameOrId("quizzes");
  const users = app.findCollectionByNameOrId("users");

  const collection = new Collection({ type: "base", name: "quiz_attempts" });
  collection.fields.add(new RelationField({
    name: "quiz", required: true, maxSelect: 1, collectionId: quizzes.id, cascadeDelete: true,
  }));
  collection.fields.add(new RelationField({
    name: "student", required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: true,
  }));
  collection.fields.add(new JSONField({ name: "answers", required: false, maxSize: 200000 }));
  collection.fields.add(new NumberField({ name: "score", required: false }));
  collection.fields.add(new NumberField({ name: "max_score", required: false }));
  collection.fields.add(new BoolField({ name: "passed", required: false }));
  collection.fields.add(new DateField({ name: "started_at", required: false }));
  collection.fields.add(new DateField({ name: "completed_at", required: false }));
  collection.indexes = [
    "CREATE INDEX `idx_quiz_attempts_student` ON `quiz_attempts` (`student`)",
    "CREATE INDEX `idx_quiz_attempts_quiz` ON `quiz_attempts` (`quiz`)",
  ];
  // list/view/update/delete rules validate own fields fine on a new collection;
  // createRule does not, so it's set in a second save below.
  collection.listRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || student = @request.auth.id)';
  collection.viewRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || student = @request.auth.id)';
  collection.updateRule = null; // server (grading hook) / superuser only
  collection.deleteRule = null;
  app.save(collection);

  const c = app.findCollectionByNameOrId("quiz_attempts");
  c.createRule = '@request.auth.id != "" && student = @request.auth.id';
  app.save(c);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("quiz_attempts"));
});
