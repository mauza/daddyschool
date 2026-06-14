/// <reference path="../pb_data/types.d.ts" />

// questions — belong to a quiz. `correct_answer` is a HIDDEN field: it is never
// returned to non-superusers over the API, so students get prompts + choices but
// not the key. The grading hook reads it via direct DB access (Phase 2).
migrate((app) => {
  const quizzes = app.findCollectionByNameOrId("quizzes");

  const collection = new Collection({ type: "base", name: "questions" });
  collection.fields.add(new TextField({ name: "key", required: true, max: 200 }));
  collection.fields.add(new RelationField({
    name: "quiz", required: true, maxSelect: 1, collectionId: quizzes.id, cascadeDelete: true,
  }));
  collection.fields.add(new EditorField({ name: "prompt", required: true }));
  collection.fields.add(new SelectField({
    name: "type", required: true, maxSelect: 1,
    values: ["multiple_choice", "multi_select", "true_false", "short_answer"],
  }));
  collection.fields.add(new JSONField({ name: "choices", required: false, maxSize: 50000 }));
  // Hidden answer key — never sent to students.
  collection.fields.add(new JSONField({ name: "correct_answer", required: false, maxSize: 50000, hidden: true }));
  collection.fields.add(new NumberField({ name: "points", required: false, min: 0 }));
  collection.fields.add(new TextField({ name: "explanation", required: false, max: 2000 }));
  collection.fields.add(new NumberField({ name: "sort", required: false }));
  collection.indexes = [
    "CREATE UNIQUE INDEX `idx_questions_key` ON `questions` (`key`)",
  ];
  // Visible when the parent quiz is published and in the student's curriculum.
  collection.listRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || (quiz.published = true && quiz.curriculum = @request.auth.school.curriculum))';
  collection.viewRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || (quiz.published = true && quiz.curriculum = @request.auth.school.curriculum))';
  collection.createRule = null;
  collection.updateRule = null;
  collection.deleteRule = null;
  app.save(collection);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("questions"));
});
