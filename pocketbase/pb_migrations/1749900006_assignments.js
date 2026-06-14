/// <reference path="../pb_data/types.d.ts" />

// assignments — work a student submits. Scoped to a curriculum (+ optional lesson/subject).
migrate((app) => {
  const curricula = app.findCollectionByNameOrId("curricula");
  const subjects = app.findCollectionByNameOrId("subjects");
  const lessons = app.findCollectionByNameOrId("lessons");

  const collection = new Collection({ type: "base", name: "assignments" });
  collection.fields.add(new TextField({ name: "key", required: true, max: 150 }));
  collection.fields.add(new RelationField({
    name: "curriculum", required: true, maxSelect: 1, collectionId: curricula.id, cascadeDelete: true,
  }));
  collection.fields.add(new RelationField({
    name: "lesson", required: false, maxSelect: 1, collectionId: lessons.id, cascadeDelete: false,
  }));
  collection.fields.add(new RelationField({
    name: "subject", required: false, maxSelect: 1, collectionId: subjects.id, cascadeDelete: false,
  }));
  collection.fields.add(new TextField({ name: "title", required: true, max: 300 }));
  collection.fields.add(new EditorField({ name: "instructions", required: false }));
  collection.fields.add(new FileField({ name: "attachments", required: false, maxSelect: 20, maxSize: 52428800 }));
  collection.fields.add(new DateField({ name: "due_date", required: false }));
  collection.fields.add(new BoolField({ name: "published", required: false }));
  collection.indexes = [
    "CREATE UNIQUE INDEX `idx_assignments_key` ON `assignments` (`key`)",
  ];
  collection.listRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || (published = true && curriculum = @request.auth.school.curriculum))';
  collection.viewRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || (published = true && curriculum = @request.auth.school.curriculum))';
  collection.createRule = null;
  collection.updateRule = null;
  collection.deleteRule = null;
  app.save(collection);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("assignments"));
});
