/// <reference path="../pb_data/types.d.ts" />

// submissions — runtime data. A student submits work for an assignment; the
// teacher grades via the admin UI. Never touched by `schoolctl`.
migrate((app) => {
  const assignments = app.findCollectionByNameOrId("assignments");
  const users = app.findCollectionByNameOrId("users");

  const collection = new Collection({ type: "base", name: "submissions" });
  collection.fields.add(new RelationField({
    name: "assignment", required: true, maxSelect: 1, collectionId: assignments.id, cascadeDelete: true,
  }));
  collection.fields.add(new RelationField({
    name: "student", required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: true,
  }));
  collection.fields.add(new EditorField({ name: "content", required: false }));
  collection.fields.add(new FileField({ name: "attachments", required: false, maxSelect: 20, maxSize: 52428800 }));
  collection.fields.add(new SelectField({ name: "status", required: false, maxSelect: 1, values: ["submitted", "graded"] }));
  collection.fields.add(new TextField({ name: "grade", required: false, max: 50 }));
  collection.fields.add(new EditorField({ name: "feedback", required: false }));
  collection.fields.add(new DateField({ name: "submitted_at", required: false }));
  collection.indexes = [
    "CREATE INDEX `idx_submissions_student` ON `submissions` (`student`)",
    "CREATE INDEX `idx_submissions_assignment` ON `submissions` (`assignment`)",
  ];
  collection.listRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || student = @request.auth.id)';
  collection.viewRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || student = @request.auth.id)';
  collection.updateRule = null; // teacher grades via admin (superuser); hardening hook can open this later
  collection.deleteRule = null;
  app.save(collection);

  const c = app.findCollectionByNameOrId("submissions");
  c.createRule = '@request.auth.id != "" && student = @request.auth.id';
  app.save(c);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("submissions"));
});
