/// <reference path="../pb_data/types.d.ts" />

// lesson_progress — runtime data. One row per (student, lesson). The student marks
// a lesson done; the grading hook also completes it when a linked quiz is passed.
migrate((app) => {
  const lessons = app.findCollectionByNameOrId("lessons");
  const users = app.findCollectionByNameOrId("users");

  const collection = new Collection({ type: "base", name: "lesson_progress" });
  collection.fields.add(new RelationField({
    name: "student", required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: true,
  }));
  collection.fields.add(new RelationField({
    name: "lesson", required: true, maxSelect: 1, collectionId: lessons.id, cascadeDelete: true,
  }));
  collection.fields.add(new SelectField({
    name: "status", required: false, maxSelect: 1, values: ["not_started", "in_progress", "completed"],
  }));
  collection.fields.add(new DateField({ name: "completed_at", required: false }));
  collection.indexes = [
    // One progress row per student+lesson.
    "CREATE UNIQUE INDEX `idx_lesson_progress_student_lesson` ON `lesson_progress` (`student`, `lesson`)",
  ];
  collection.listRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || student = @request.auth.id)';
  collection.viewRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || student = @request.auth.id)';
  collection.updateRule = '@request.auth.id != "" && student = @request.auth.id';
  collection.deleteRule = null;
  app.save(collection);

  const c = app.findCollectionByNameOrId("lesson_progress");
  c.createRule = '@request.auth.id != "" && student = @request.auth.id';
  app.save(c);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("lesson_progress"));
});
